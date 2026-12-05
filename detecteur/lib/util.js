/** Petites fonctions partagées. `round` imite l'arrondi « half to even » de Python. */

export function round(x, digits = 0) {
  if (!Number.isFinite(x)) return x;
  const p = 10 ** digits;
  const n = x * p;
  const sign = n < 0 ? -1 : 1;
  const a = Math.abs(n);
  const f = Math.floor(a);
  const diff = a - f;
  let r;
  if (Math.abs(diff - 0.5) < 1e-8) r = f % 2 === 0 ? f : f + 1;
  else r = Math.round(a);
  const out = (sign * r) / p;
  return digits === 0 ? out : Number(out.toFixed(digits));
}

export function bisectLeft(arr, x) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function bisectRight(arr, x) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function mean(vals) {
  let s = 0;
  for (const v of vals) s += v;
  return s / vals.length;
}

/** Écart-type de population, comme statistics.pstdev. */
export function pstdev(vals) {
  const m = mean(vals);
  let s = 0;
  for (const v of vals) s += (v - m) ** 2;
  return Math.sqrt(s / vals.length);
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function dateFr(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const LIMITE_MOT = String.raw`(?:(?<![\p{L}\p{N}_])(?=[\p{L}\p{N}_])|(?<=[\p{L}\p{N}_])(?![\p{L}\p{N}_]))`;

/** `\w`, `\W`, `\b` et `\d` au sens d'Unicode, comme les expressions Python 3. */
export function pySource(src) {
  return src
    .replace(/\\b/g, LIMITE_MOT)
    .replace(/\\W/g, String.raw`[^\p{L}\p{N}_]`)
    .replace(/\\w/g, String.raw`[\p{L}\p{N}_]`)
    .replace(/\\d/g, String.raw`\p{Nd}`);
}

export function pyRe(src, flags = "iu") {
  return new RegExp(pySource(src), flags);
}

export function toutes(re, texte) {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const g = new RegExp(re.source, flags);
  return [...texte.matchAll(g)].map((m) => m[0]);
}

export function urlHttp(u) {
  try {
    const x = new URL(u);
    if (x.protocol === "http:" || x.protocol === "https:") return x.href;
  } catch {
    /* adresse illisible */
  }
  return "";
}
