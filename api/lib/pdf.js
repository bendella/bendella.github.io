/** Texte d'un PDF simple (flux non compressé ou FlateDecode), sans dépendance npm. */
import { inflateRawSync, inflateSync } from "node:zlib";

function indexFlux(buf, depuis) {
  let i = depuis;
  while (i < buf.length) {
    const j = buf.indexOf("stream", i);
    if (j < 0) return -1;
    const avant = j > 0 ? buf[j - 1] : 0;
    if (avant === 0x0a || avant === 0x0d || avant === 0x20 || avant === 0x09 || avant === 0x3e || j === 0) return j;
    i = j + 6;
  }
  return -1;
}

function decoderChaine(corps) {
  let out = "";
  for (let i = 0; i < corps.length; i++) {
    const c = corps[i];
    if (c !== "\\") {
      out += c;
      continue;
    }
    const n = corps[++i];
    if (n === "n") out += "\n";
    else if (n === "r") out += "\r";
    else if (n === "t") out += "\t";
    else if (n === "(" || n === ")" || n === "\\") out += n;
    else if (n >= "0" && n <= "7") {
      let oct = n;
      for (let k = 0; k < 2 && corps[i + 1] >= "0" && corps[i + 1] <= "7"; k++) oct += corps[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (n) out += n;
  }
  return out;
}

function decoderHex(hex) {
  const propre = hex.replace(/\s+/g, "");
  if (propre.length < 4) return "";
  if (propre.slice(0, 4).toUpperCase() === "FEFF") {
    let out = "";
    for (let i = 4; i + 3 < propre.length; i += 4) {
      out += String.fromCharCode(parseInt(propre.slice(i, i + 4), 16));
    }
    return out;
  }
  let out = "";
  for (let i = 0; i + 1 < propre.length; i += 2) out += String.fromCharCode(parseInt(propre.slice(i, i + 2), 16));
  return out;
}

function chaines(latin1) {
  const morceaux = [];
  const re = /\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>/g;
  for (const m of latin1.matchAll(re)) {
    const brut = m[0];
    if (brut.startsWith("(")) morceaux.push(decoderChaine(brut.slice(1, -1)));
    else morceaux.push(decoderHex(brut.slice(1, -1)));
  }
  return morceaux.join(" ");
}

export function extraireTextePdf(octets) {
  const buf = Buffer.isBuffer(octets) ? octets : Buffer.from(octets);
  if (buf.length < 5 || buf.subarray(0, 5).toString("latin1") !== "%PDF-") return "";
  const textes = [];
  let i = 0;
  while (i < buf.length) {
    const debut = indexFlux(buf, i);
    if (debut < 0) break;
    const dictStart = buf.lastIndexOf("<<", debut);
    const dict = dictStart >= 0 ? buf.subarray(Math.max(0, debut - 500), debut).toString("latin1") : "";
    let dataStart = debut + 6;
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buf[dataStart] === 0x0a || buf[dataStart] === 0x0d) dataStart += 1;
    const fin = buf.indexOf("endstream", dataStart);
    if (fin < 0) break;
    let data = buf.subarray(dataStart, fin);
    const image = /DCTDecode|JPXDecode|CCITTFaxDecode|JBIG2Decode|Subtype\s*\/Image/.test(dict);
    if (!image && /FlateDecode/.test(dict)) {
      try {
        data = inflateSync(data);
      } catch {
        try {
          data = inflateRawSync(data);
        } catch {
          data = Buffer.alloc(0);
        }
      }
    } else if (/\/Filter/.test(dict) && !/FlateDecode/.test(dict)) {
      data = Buffer.alloc(0);
    }
    if (data.length) textes.push(chaines(data.toString("latin1")));
    i = fin + 9;
  }
  return textes.join(" ").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
