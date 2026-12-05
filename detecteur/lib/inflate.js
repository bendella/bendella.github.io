/**
 * Décompression « deflate » brute (RFC 1951) en JavaScript pur.
 * Secours pour les navigateurs sans DecompressionStream("deflate-raw")
 * (Safari avant 16.4, Chrome avant 103) : sans lui, aucun .docx ne s'ouvre.
 */
import { t } from "./i18n.js?v=20261205r11";
const LONG_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LONG_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDRE_CL = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Table de Huffman canonique : comptes par longueur et symboles triés. */
function table(longueurs) {
  const comptes = new Uint16Array(16);
  for (const l of longueurs) comptes[l] += 1;
  comptes[0] = 0;
  const debuts = new Uint16Array(16);
  for (let i = 1; i < 16; i++) debuts[i] = debuts[i - 1] + comptes[i - 1];
  const symboles = new Uint16Array(longueurs.length);
  for (let s = 0; s < longueurs.length; s++) if (longueurs[s]) symboles[debuts[longueurs[s]]++] = s;
  return { comptes, symboles };
}

let FIXE = null;
function tablesFixes() {
  if (FIXE) return FIXE;
  const l = new Uint8Array(288);
  l.fill(8, 0, 144);
  l.fill(9, 144, 256);
  l.fill(7, 256, 280);
  l.fill(8, 280, 288);
  FIXE = { lit: table(l), dist: table(new Uint8Array(30).fill(5)) };
  return FIXE;
}

export function inflateRawJs(entree) {
  const src = entree instanceof Uint8Array ? entree : new Uint8Array(entree);
  let pos = 0;
  let bits = 0;
  let nb = 0;
  let out = new Uint8Array(Math.max(1024, src.length * 4));
  let n = 0;

  const lire = (k) => {
    while (nb < k) {
      if (pos >= src.length) throw new Error(t("Fichier compressé abîmé."));
      bits |= src[pos++] << nb;
      nb += 8;
    }
    const v = bits & ((1 << k) - 1);
    bits >>>= k;
    nb -= k;
    return v;
  };
  const decoder = (t) => {
    let code = 0;
    let premier = 0;
    let index = 0;
    for (let len = 1; len < 16; len++) {
      code |= lire(1);
      const c = t.comptes[len];
      if (code - c < premier) return t.symboles[index + (code - premier)];
      index += c;
      premier += c;
      premier <<= 1;
      code <<= 1;
    }
    throw new Error("Code de Huffman invalide.");
  };
  const place = (k) => {
    if (n + k <= out.length) return;
    let taille = out.length * 2;
    while (taille < n + k) taille *= 2;
    const plus = new Uint8Array(taille);
    plus.set(out.subarray(0, n));
    out = plus;
  };

  let dernier = 0;
  while (!dernier) {
    dernier = lire(1);
    const type = lire(2);
    if (type === 0) {
      bits = 0;
      nb = 0;
      if (pos + 4 > src.length) throw new Error(t("Fichier compressé abîmé."));
      const len = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      if (pos + len > src.length) throw new Error(t("Fichier compressé abîmé."));
      place(len);
      out.set(src.subarray(pos, pos + len), n);
      n += len;
      pos += len;
      continue;
    }
    let lit;
    let dist;
    if (type === 1) ({ lit, dist } = tablesFixes());
    else if (type === 2) {
      const hlit = lire(5) + 257;
      const hdist = lire(5) + 1;
      const hclen = lire(4) + 4;
      const lcl = new Uint8Array(19);
      for (let i = 0; i < hclen; i++) lcl[ORDRE_CL[i]] = lire(3);
      const tcl = table(lcl);
      const longueurs = new Uint8Array(hlit + hdist);
      for (let i = 0; i < hlit + hdist;) {
        const s = decoder(tcl);
        if (s < 16) longueurs[i++] = s;
        else {
          let rep;
          let val = 0;
          if (s === 16) {
            if (!i) throw new Error(t("Fichier compressé abîmé."));
            val = longueurs[i - 1];
            rep = 3 + lire(2);
          } else if (s === 17) rep = 3 + lire(3);
          else rep = 11 + lire(7);
          if (i + rep > longueurs.length) throw new Error(t("Fichier compressé abîmé."));
          longueurs.fill(val, i, i + rep);
          i += rep;
        }
      }
      lit = table(longueurs.subarray(0, hlit));
      dist = table(longueurs.subarray(hlit));
    } else throw new Error(t("Fichier compressé abîmé."));

    for (;;) {
      const s = decoder(lit);
      if (s < 256) {
        place(1);
        out[n++] = s;
      } else if (s === 256) break;
      else {
        const k = s - 257;
        if (k >= 29) throw new Error(t("Fichier compressé abîmé."));
        const len = LONG_BASE[k] + lire(LONG_EXTRA[k]);
        const d = decoder(dist);
        if (d >= 30) throw new Error(t("Fichier compressé abîmé."));
        const recul = DIST_BASE[d] + lire(DIST_EXTRA[d]);
        if (recul > n) throw new Error(t("Fichier compressé abîmé."));
        place(len);
        for (let i = 0; i < len; i++, n++) out[n] = out[n - recul];
      }
    }
  }
  return out.slice(0, n);
}
