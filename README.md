# bendella.github.io

Site statique publié par GitHub Pages, au domaine [detecteuriaplagiat.com](https://detecteuriaplagiat.com/). L’outil de lecture est à [/detecteur/](https://detecteuriaplagiat.com/detecteur/) : similitudes, indices d’écriture automatique, textes altérés et réécriture de style, calculés dans le navigateur.

## GitHub Pages

Le dépôt s’appelle `bendella.github.io` : c’est un site utilisateur. Le fichier `CNAME` publie le domaine `detecteuriaplagiat.com` (apex en A vers les adresses GitHub Pages, `www` en CNAME vers `bendella.github.io`). L’adresse `https://bendella.github.io/` reste celle du dépôt. La source déjà en place est la branche par défaut `claude/compilatio-plagiarism-detection-dzrup3`, dossier `/` (déploiement « depuis une branche », pas une action).

Jekyll ne sert qu’à ne pas publier les fichiers de travail, listés dans `_config.yml` (`outils/`, `traductions/`, `api/`, `detecteur/test/`, `README.md`, `package.json`, `vercel.json`, `.claude/`). Les pages HTML n’ont pas d’en-tête Jekyll et sont copiées telles quelles. Il ne faut pas ajouter de fichier `.nojekyll` : il désactiverait cette exclusion et rendrait ces fichiers accessibles.

Aucun build local n’est nécessaire pour les pages. Après un push sur cette branche, Pages republie le site.

## Langues

Le français est la langue de référence. La version anglaise (`/en/`) est générée à partir des pages françaises. Les anciennes versions arabe, hindi, chinoise et turque ne sont plus publiées : GitHub Pages répond 404 pour ces adresses, car il ne sait pas renvoyer 410. Si le même dépôt est servi par Vercel, `vercel.json` répond 410 pour `/ar`, `/hi`, `/zh`, `/tr` et leurs sous-chemins.

```
node outils/generer-langues.mjs
```

Les traductions sont dans `traductions/en.json` : `pages` pour les textes des pages HTML, `js` pour les messages de l’outil et du bandeau d’information (publiés dans `assets/i18n/en.js`). Après une modification d’une page française ou d’un message de l’outil, ajoutez la traduction de la nouvelle phrase, puis relancez le script. S’il manque une traduction, le script s’arrête et liste les phrases ; `npm test` échoue aussi tant que les pages générées ne sont pas à jour.

L’indice d’IA n’est réglé que pour le français et l’anglais, et les suggestions de réécriture ne repèrent que des tournures françaises : les pages traduites le disent.

## Recherche web (Vercel)

Le dossier `api/` est une fonction sans serveur. La page l’appelle seulement si on lance « Recherche web automatique ». Sans ce service, l’analyse locale et les liens Google continuent de marcher.

La fonction cherche chaque fragment, obtient le texte des 1 à 3 premières pages, et indique `fragmentTrouve` seulement si la phrase normalisée (casse, accents, espaces) est dans ce texte. La page refait la même vérification avant de compter la source. Un lien sans la phrase reste une piste écartée.

Avec `TAVILY_API_KEY`, le texte vient d’abord du champ `raw_content` de la recherche (`include_raw_content`), puis de l’endpoint Extract de Tavily pour les pages où la phrase manque encore. La lecture directe du site, y compris un PDF simple (FlateDecode ou non compressé), n’est qu’un secours si Tavily n’a pas renvoyé la phrase. Les autres fournisseurs n’ont pas cet extrait : on lit la page directement.

Ordre des fournisseurs, selon les variables d’environnement :

1. `TAVILY_API_KEY`
2. `SERPER_API_KEY`
3. `BRAVE_API_KEY`
4. Sinon DuckDuckGo HTML, marqué comme recherche au mieux (peu de liens, parfois aucun).

Limites par requête : 4 fragments, 3 pages, 9 secondes au total, 6 secondes par lecture directe, 700 Ko lus, 50 000 caractères gardés. Au plus 12 requêtes par adresse IP et par fenêtre de 10 minutes, sur chaque instance. Les adresses locales et les redirections vers un réseau privé sont refusées. Le CORS n’autorise que `https://detecteuriaplagiat.com`, `https://www.detecteuriaplagiat.com`, `https://bendella.github.io`, `http://localhost` et `http://127.0.0.1` (n’importe quel port). Après un changement de cette liste, il faut redéployer le projet Vercel : GitHub Pages ne publie pas `api/`.

Aucun `npm install` : le backend n’a pas de dépendance. Fichiers à déposer tels quels (Vercel n’est pas relié au dépôt) :

- `package.json` (seulement `"type": "module"`, pas de dépendances)
- `vercel.json`
- `api/recherche.js`
- `api/lib/extraire.js`
- `api/lib/moteur.js`
- `api/lib/urls.js`
- `api/lib/pdf.js`

### Importer le dépôt dans Vercel

1. Sur [vercel.com](https://vercel.com), **Add New… → Project**, puis importer `bendella/bendella.github.io`.
2. **Framework Preset** : Other.
3. **Root Directory** : `./` (la racine du dépôt, pour que `api/recherche.js` soit détecté).
4. **Build Command** : laisser vide.
5. **Output Directory** : laisser vide.
6. **Project Name** : `bendella-github-io`, pour que l’adresse corresponde à celle déjà utilisée par la page : `https://bendella-github-io.vercel.app/api/recherche`. Un autre nom fonctionne : il faut alors changer l’adresse par défaut dans `detecteur/lib/web.js`.
7. **Environment Variables** (Production, et Preview si vous voulez) :
   - `TAVILY_API_KEY` — facultatif, utilisé en premier
   - `SERPER_API_KEY` — facultatif
   - `BRAVE_API_KEY` — facultatif
   - N’en mettre aucune laisse le secours DuckDuckGo.
8. Deploy. L’endpoint est `https://<projet>.vercel.app/api/recherche` (POST JSON `{ "fragments": ["…"] }`).

La page mémorise seulement la case « Lancer cette recherche après l’analyse », dans le navigateur. L’adresse du service n’est pas affichée.

## Tests

```bash
node --test detecteur/test/*.test.mjs api/test/*.test.mjs
```

Ou `npm test`.

## Site public

Les pages (accueil, outil, confidentialité, mentions légales, contact) sont du HTML statique. Le nom affiché, l’encart maison et les annonces se règlent dans `assets/config.js`.

- Identifiant éditeur AdSense : `publicite.adsense.client` (déjà renseigné). Le même numéro est dans `ads.txt` et dans la balise `<meta name="google-adsense-account">` de chaque page.
- Le script `adsbygoogle.js` est dans le `<head>` de chaque page publique, sans condition. Le consentement européen passe par le message CMP natif de Google AdSense. Le bandeau maison informe seulement et ne bloque pas ce script.
- Unités manuelles : coller les numéros dans `publicite.adsense.emplacements.accueil` et `.outil`. Tant qu’ils sont vides, ou qu’une annonce ne se remplit pas, l’encart `publicite.maison` s’affiche.
- Changer le nom du site : le champ `marque`.
