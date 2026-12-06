import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

function ipv4Prive(host) {
  const [a, b] = host.split(".").map((n) => Number(n));
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function ipv6Prive(host) {
  const h = host.toLowerCase();
  // Adresse IPv4 écrite en IPv6 (::ffff:127.0.0.1 ou ::ffff:7f00:1) : on juge l'IPv4 qu'elle cache.
  const mappee = /^(?:0*:)*:?ffff:(.+)$/.exec(h) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mappee) {
    const reste = mappee[1];
    if (isIP(reste) === 4) return ipv4Prive(reste);
    const m = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(reste);
    if (m) {
      const a = parseInt(m[1], 16), b = parseInt(m[2], 16);
      return ipv4Prive(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`);
    }
    return true;
  }
  return h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || /^fe[89ab]/.test(h) || h.startsWith("ff");
}

/** Adresse http(s) publique, sans identifiants ni cible locale. */
export function urlPublique(valeur) {
  let u;
  try {
    u = new URL(valeur);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (host === "metadata.google.internal" || host === "metadata.google.com") return false;
  const version = isIP(host);
  if (version === 4) return !ipv4Prive(host);
  if (version === 6) return !ipv6Prive(host);
  return true;
}

export async function urlPubliqueResolue(valeur) {
  if (!urlPublique(valeur)) return false;
  const host = new URL(valeur).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return true;
  try {
    const adresses = await lookup(host, { all: true });
    if (!adresses.length) return false;
    return adresses.every((a) => urlPublique(`http://${a.address}/`));
  } catch {
    // Sans réponse du DNS, on ne sait pas où mène l'adresse : on refuse.
    return false;
  }
}

const ORIGINES = new Set([
  "https://bendella.github.io",
  "https://detecteuriaplagiat.com",
  "https://www.detecteuriaplagiat.com",
]);

export function origineAutorisee(origin) {
  if (!origin) return false;
  if (ORIGINES.has(origin)) return true;
  try {
    const u = new URL(origin);
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}
