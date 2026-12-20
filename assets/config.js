/**
 * Marque, contact et publicité — le seul fichier à modifier au quotidien.
 *
 * Marque
 *   `marque` met à jour le nom affiché (en-tête, pied de page, bandeau cookies,
 *   titres). Le même nom est repris en dur dans les <title> pour les visiteurs
 *   sans JavaScript : s'il change, les textes de repli suivent au chargement.
 *
 * AdSense
 *   L'identifiant éditeur est déjà dans `publicite.adsense.client`.
 *   Il est aussi dans ads.txt et dans <meta name="google-adsense-account">
 *   (balise fixe, lue par Google sans JavaScript).
 *   adsbygoogle.js est dans le <head> de chaque page publique, sans condition.
 *   Le consentement européen passe par le message CMP natif de Google AdSense.
 *   `auto: true` laisse les annonces automatiques s’appuyer sur ce script.
 *   Collez les numéros d'unités manuelles dans `emplacements` quand elles
 *   existent. Une chaîne vide laisse l'encart maison (ou un cadre « Publicité »
 *   si `maison.actif` est false). Si une unité ne se remplit pas — compte
 *   désactivé, site pas encore approuvé — l'encart maison revient.
 *
 * Encart maison
 *   `publicite.maison` : titre, texte, url (https://…, mailto:… ou chemin
 *   commençant par /) et libellé. C'est la publicité de repli, sans cookie tiers.
 */
window.SITE = {
  marque: "Alinéa",
  baseline: "Lire un texte de près",
  // Adresse en deux morceaux : elle n’apparaît pas en clair dans le code,
  // ce qui gêne les robots qui ramassent les adresses pour le spam.
  email: { nom: "bendella2004", domaine: "gmail.com" },
  // Pas de nom ni de ville : l’éditeur ne souhaite pas les afficher.
  // Numéro de déclaration CNDP : à remplir seulement quand la déclaration est
  // déposée. Vide, aucune mention n’est affichée (ne rien annoncer de faux).
  cndp: "",
  url: "https://detecteuriaplagiat.com",
  // Recherche web facultative. L’analyse locale n’appelle pas cette adresse.
  rechercheUrl: "https://api.detecteuriaplagiat.com/api/recherche",
  publicite: {
    adsense: {
      client: "ca-pub-7755631380768066",
      auto: true,
      emplacements: {
        accueil: "",
        outil: "",
      },
    },
    maison: {
      actif: true,
      titre: "Rendre la phrase plus claire",
      texte: "La réécriture travaille le style : verbes concrets, rythme moins mécanique, sources toujours citées. Elle ne sert pas à masquer un emprunt.",
      url: "/detecteur/",
      libelle: "Ouvrir l’outil",
    },
  },
};
