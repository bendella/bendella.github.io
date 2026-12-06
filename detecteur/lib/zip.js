/** Lecteur ZIP minimal (stockage et deflate) pour les .docx, sans dépendance. */
import { inflateRawJs } from "./inflate.js?v=20261206r12";
import { t } from "./i18n.js?v=20261206r12";

async function inflateRaw(bytes) {
  // Le décompresseur du navigateur est plus rapide ; s'il manque (anciens
  // iPhone, anciens Android) ou refuse « deflate-raw », le secours JS prend le relais.
  if (typeof DecompressionStream === "function") {
    try {
      const ds = new DecompressionStream("deflate-raw");
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      // on passe au secours
    }
  }
  return inflateRawJs(bytes);
}

export async function deflateRaw(bytes) {
  const cs = new CompressionStream("deflate-raw");
  const stream = new Blob([bytes]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function creerZip(fichiers) {
  const enc = new TextEncoder();
  const parts = [];
  const centrals = [];
  let offset = 0;
  for (const f of fichiers) {
    const name = enc.encode(f.nom);
    const data = f.data instanceof Uint8Array ? f.data : enc.encode(f.data);
    const local = new Uint8Array(30 + name.length + data.length);
    const v = new DataView(local.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(8, f.method || 0, true);
    v.setUint32(18, data.length, true);
    v.setUint32(22, f.tailleOriginale ?? data.length, true);
    v.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    // Le champ « taille non compressée » ci-dessus est faux si method=8 et qu'on
    // passe déjà les octets compressés : l'appelant renseigne tailleOriginale.
    if (f.method === 8 && f.tailleOriginale != null) {
      v.setUint32(18, data.length, true);
      v.setUint32(22, f.tailleOriginale, true);
    }
    const central = new Uint8Array(46 + name.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(10, f.method || 0, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, f.tailleOriginale ?? data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.set(name, 46);
    parts.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cdStart = offset;
  let cdSize = 0;
  for (const c of centrals) {
    parts.push(c);
    cdSize += c.length;
  }
  const eocd = new Uint8Array(22);
  const e = new DataView(eocd.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, fichiers.length, true);
  e.setUint16(10, fichiers.length, true);
  e.setUint32(12, cdSize, true);
  e.setUint32(16, cdStart, true);
  parts.push(eocd);
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function lireZip(buffer, garder = null) {
  const buf = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  const min = Math.max(0, buf.length - 22 - 65536);
  for (let i = buf.length - 22; i >= min; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(t("Archive ZIP illisible."));
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || view.getUint32(p, true) !== 0x02014b50) {
      throw new Error(t("Archive ZIP illisible."));
    }
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOff = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    const lhName = view.getUint16(localOff + 26, true);
    const lhExtra = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lhName + lhExtra;
    if (garder && !garder(name)) {
      p += 46 + nameLen + extraLen + commentLen;
      continue;
    }
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = comp;
    else if (method === 8) data = await inflateRaw(comp);
    else throw new Error(t("Compression ZIP non prise en charge dans ce fichier."));
    files[name] = data;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
