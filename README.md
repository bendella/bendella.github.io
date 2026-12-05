# bendella.github.io

Site statique publié par GitHub Pages. L’outil de lecture est à [/detecteur/](https://bendella.github.io/detecteur/) : similitudes, indices d’écriture automatique, textes altérés et réécriture de style, calculés dans le navigateur.

## GitHub Pages

Le dépôt s’appelle `bendella.github.io` : c’est un site utilisateur, servi à la racine de `https://bendella.github.io/`. La source déjà en place est la branche par défaut `claude/compilatio-plagiarism-detection-dzrup3`, dossier `/` (déploiement « depuis une branche », pas une action). Un fichier `.nojekyll` évite que Jekyll ne filtre des fichiers.

Aucun build n’est nécessaire. Après un push sur cette branche, Pages republie le site tel quel.

## Recherche web (Vercel)

Le dossier `api/` est une fonction sans serveur. La page l’appelle seulement si on lance « Recherche web automatique ». Sans ce service, l’analyse locale et les liens Google continuent de marcher.

La fonction cherche chaque fragment, obtient le texte des 1 à 3 premières pages, et indique `fragmentTrouve` seulement si la phrase normalisée (casse, accents, espaces) est dans ce texte. La page refait la même vérification avant de compter la source. Un lien sans la phrase reste une piste écartée.

Avec `TAVILY_API_KEY`, le texte vient d’abord du champ `raw_content` de la recherche (`include_raw_content`), puis de l’endpoint Extract de Tavily pour les pages où la phrase manque encore. La lecture directe du site, y compris un PDF simple (FlateDecode ou non compressé), n’est qu’un secours si Tavily n’a pas renvoyé la phrase. Les autres fournisseurs n’ont pas cet extrait : on lit la page directement.

Ordre des fournisseurs, selon les variables d’environnement :

1. `TAVILY_API_KEY`
2. `SERPER_API_KEY`
3. `BRAVE_API_KEY`
4. Sinon DuckDuckGo HTML, marqué comme recherche au mieux (peu de liens, parfois aucun).

Limites par requête : 4 fragments, 3 pages, 9 secondes au total, 6 secondes par lecture directe, 700 Ko lus, 50 000 caractères gardés. Au plus 12 requêtes par adresse IP et par fenêtre de 10 minutes, sur chaque instance. Les adresses locales et les redirections vers un réseau privé sont refusées. Le CORS n’autorise que `https://bendella.github.io`, `http://localhost` et `http://127.0.0.1` (n’importe quel port).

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
6. **Project Name** : `bendella-github-io`, pour que l’adresse corresponde à celle déjà proposée dans la page : `https://bendella-github-io.vercel.app/api/recherche`. Un autre nom fonctionne : il suffit de coller l’adresse réelle dans le champ « Adresse du service ».
7. **Environment Variables** (Production, et Preview si vous voulez) :
   - `TAVILY_API_KEY` — facultatif, utilisé en premier
   - `SERPER_API_KEY` — facultatif
   - `BRAVE_API_KEY` — facultatif
   - N’en mettre aucune laisse le secours DuckDuckGo.
8. Deploy. L’endpoint est `https://<projet>.vercel.app/api/recherche` (POST JSON `{ "fragments": ["…"] }`).

La page mémorise l’adresse et la case « Lancer cette recherche après l’analyse » dans le navigateur uniquement.

## Tests

```bash
node --test detecteur/test/*.test.mjs api/test/*.test.mjs
```

Ou `npm test`.
