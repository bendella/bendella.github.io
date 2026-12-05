/**
 * Fonction Vercel : POST { fragments: string[] }
 * Cherche chaque fragment, lit le texte des pages, et marque celles où la phrase est vraiment présente.
 */
import { executerRecherche } from "./lib/moteur.js";
import { origineAutorisee } from "./lib/urls.js";

function entetesCors(origin) {
  const entetes = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origineAutorisee(origin)) entetes["Access-Control-Allow-Origin"] = origin;
  return entetes;
}

function poserCors(res, origin) {
  for (const [cle, valeur] of Object.entries(entetesCors(origin))) res.setHeader(cle, valeur);
}

async function lireCorps(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body) return JSON.parse(req.body);
  const morceaux = [];
  let total = 0;
  for await (const c of req) {
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
    total += buf.length;
    if (total > 20_000) throw new Error("corps trop grand");
    morceaux.push(buf);
  }
  if (!morceaux.length) return {};
  return JSON.parse(Buffer.concat(morceaux).toString("utf8"));
}

export default async function handler(req, res) {
  const origin = req.headers?.origin || "";
  if (req.method === "OPTIONS") {
    poserCors(res, origin);
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    poserCors(res, origin);
    res.status(405).json({ erreur: "Utilisez POST." });
    return;
  }
  if (origin && !origineAutorisee(origin)) {
    res.status(403).json({ erreur: "Origine non autorisée." });
    return;
  }
  let corps;
  try {
    corps = await lireCorps(req);
  } catch {
    poserCors(res, origin);
    res.status(400).json({ erreur: "JSON illisible." });
    return;
  }
  const ip = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const sortie = await executerRecherche({ fragments: corps.fragments, env: process.env, ip });
  poserCors(res, origin);
  res.status(sortie.statut).json(sortie.corps);
}
