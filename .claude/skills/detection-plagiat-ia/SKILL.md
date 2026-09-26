---
name: detection-plagiat-ia
description: Analyse anti-plagiat et anti-IA d'un document, sur le modèle de Compilatio (Magister+). Produit un rapport avec un score global de textes suspects, un taux de similitudes par source (copie exacte, reformulation, citations entre guillemets), un pourcentage de texte potentiellement généré par IA localisé passage par passage, et la détection des textes altérés (lettres cyrilliques/grecques déguisées, caractères invisibles, texte blanc caché). Utilise ce skill dès que l'utilisateur veut vérifier l'originalité d'un rapport, mémoire, devoir, thèse, article ou texte collé ; parle de plagiat, copier-coller, similitudes, taux de similitude, Compilatio, Turnitin, anti-plagiat, détecteur d'IA, texte écrit par ChatGPT/Claude/Gemini, « est-ce que c'est de l'IA ? », ou veut comparer plusieurs copies entre elles, même s'il ne nomme pas Compilatio. Aussi pour "plagiarism check", "AI detection", "was this written by AI".
---

# Détection de plagiat et d'IA (façon Compilatio)

Ce skill reproduit la **démarche publique** de Compilatio Magister+ : comparer le texte à des sources, repérer les passages probablement écrits par une IA, détecter les manipulations invisibles, puis tout présenter dans un rapport où chaque passage suspect est localisé et comparé à sa source.

Ce skill ne reproduit pas tout. Garde ces écarts en tête et dis-les à l'utilisateur :
- **Le moteur IA de Compilatio est un modèle propriétaire** entraîné sur des milliers de textes. Il annonce 94 à 99 % de fiabilité et moins de 1 % de faux positifs, mais ce sont ses propres chiffres. Ici, le score IA combine des indices de style (script) et ta propre lecture des passages. Aucun des deux n'est calibré. Un texte IA rédigé sobrement passe souvent inaperçu.
- **Compilatio interroge le web et sa propre base de documents automatiquement.** Ici, le web n'est couvert que si tu fais les recherches (étape 3). La « base » n'existe que si l'utilisateur en constitue une.
- Tout score est un **indicateur à interpréter, pas une preuve**. Compilatio le dit lui-même.

Le détail de ce qu'on sait de Compilatio (sources, seuils, ce qui est confirmé ou non) est dans `references/compilatio.md`. Lis-le si l'utilisateur pose des questions sur Compilatio lui-même.

## Les scripts

Tout est en Python 3 standard, sans installation. Seule exception : les PDF demandent `pypdf` (`pip install pypdf`) ou `pdftotext`. Le script principal est `scripts/analyser.py` (chemin relatif au dossier de ce skill ; note ce chemin absolu au début).

```bash
python3 <skill>/scripts/analyser.py DOCUMENT [DOCUMENT…] --out DOSSIER \
    [--sources FICHIER_OU_DOSSIER]… [--base DOSSIER [--ajouter-base]] \
    [--web-hits web_hits.json] [--avis avis_claude.json]
```

Formats lus : .docx, .odt, .pdf, .txt, .md, .html. Si l'utilisateur a le .docx d'origine, préfère-le au PDF : il conserve le texte blanc caché et les caractères invisibles, que la conversion en PDF efface souvent.

Pour chaque document, le script produit dans `--out` :

| Fichier | Contenu |
|---|---|
| `<nom>.rapport.html` | le rapport lisible : synthèse, texte annoté, sources, comparaisons côte à côte, détail IA, altérations |
| `<nom>.analyse.json` | tous les chiffres |
| `<nom>.requetes_web.json` | des fragments distinctifs de 10 à 14 mots, répartis dans le document, à chercher sur le web |
| `<nom>.passages_ia.json` | les passages P1, P2… avec leur score heuristique et leurs indices, pour ta relecture |
| `<nom>.reformulations_a_verifier.json` | les paires « phrase du document / phrase source » trop proches pour être dues au hasard mais pas assez pour être sûres (C12, C57…), à juger |

## Déroulé

### 1. Préparer
- Si l'utilisateur colle du texte, enregistre-le dans un fichier .txt de travail.
- Demande seulement si c'est utile et non évident : a-t-il des documents de référence à comparer (cours, anciens rapports, sources citées) ? Veut-il comparer plusieurs copies entre elles ? Tout document passé en argument est automatiquement comparé aux autres.
- Crée un dossier de travail (par défaut `analyse_plagiat/`) avec un sous-dossier `sources_web/`.

### 2. Première passe
```bash
python3 <skill>/scripts/analyser.py rapport.docx --sources refs/ --out analyse_plagiat
```
La console affiche les scores provisoires, puis une ligne « À faire » qui indique ce qui reste à juger.

### 3. Recherche web (le « moteur » de sources)
Pour chaque entrée de `requetes_web.json` :
1. Lance `WebSearch` avec la requête entre guillemets (le champ `requete`). S'il n'y a rien, relance sans les guillemets, avec les 8 à 10 mots les plus rares.
2. Récupère le texte des 1 à 3 pages les plus prometteuses et enregistre chacune dans `sources_web/` (NN = numéro) :
   - **D'abord la page brute**, qui est le texte le plus fiable : `curl -sL --max-time 20 URL -o sources_web/NN.html`. Ajoute ensuite une première ligne `URL: https://…` au fichier. Le titre est lu automatiquement.
   - **Sinon avec `WebFetch`**. Demande le texte intégral, mot pour mot, du contenu principal de la page, **sans jamais donner la phrase recherchée dans ta demande**. L'outil passe par un petit modèle : s'il connaît la phrase, il peut la « retrouver » alors qu'elle n'est pas sur la page. Enregistre le résultat dans `sources_web/NN.txt` avec cet en-tête :
     ```
     URL: https://…
     TITRE: titre de la page
     <texte de la page>
     ```
   Le script comparera alors tout le document à chaque page, et pas seulement la phrase cherchée.
3. Si la page ne peut pas être lue, mais qu'un **extrait brut** du moteur (et non le résumé) contient mot pour mot la phrase, ajoute l'entrée à `web_hits.json` :
   ```json
   [{"phrase": "fragment exact retrouvé", "url": "https://…", "titre": "…", "extrait": "extrait de la page si disponible"}]
   ```

N'invente jamais de correspondance :
- Un résultat renvoyé par le moteur ne prouve pas que la phrase figure sur la page.
- Le texte de synthèse que `WebSearch` affiche sous les liens est une **reformulation** produite par un modèle, pas un extrait. Il ne vaut jamais preuve.
- Si tu n'as pas pu vérifier, classe l'URL en « piste non vérifiée » dans ta réponse finale, jamais dans le score.
- Si la recherche web est indisponible, dis-le : le taux de similitudes ne couvre alors que les sources locales.

Si l'utilisateur soupçonne un plagiat **traduit** : cherche la source probable dans l'autre langue, traduis-en le passage dans la langue du document, puis enregistre la traduction dans `sources_web/` avec `TYPE: traduction` dans l'en-tête. Les reformulations et les passages identiques ressortiront à la passe suivante. Cela imite la détection « translingue » de Compilatio.

### 4. Tes deux jugements : reformulations et IA
Tu tiens ici le rôle que joue le modèle de langage chez Compilatio. Écris `avis_claude.json` :
```json
{
  "similitudes": {
    "C97": {"verdict": "reformulation", "source": "nom_du_fichier_source.txt", "raison": "même idée, synonymes"}
  },
  "ia": {
    "P1": {"verdict": "humain", "raison": "récit personnel, rythme irrégulier"},
    "P4": {"verdict": "ia", "raison": "tics accumulés, connecteur en tête de chaque phrase"},
    "P6": {"verdict": "incertain", "raison": "style administratif neutre"}
  }
}
```
- **Reformulations** : lis chaque paire de `reformulations_a_verifier.json`. Réponds `"reformulation"` seulement si la phrase reprend la même idée, dans le même ordre logique, que la source (synonymes, phrases fusionnées). Réponds `"non"` si elles parlent simplement du même sujet. Recopie le champ `source_nom`.
- **IA** : relis chaque passage de `passages_ia.json`, en commençant par ceux en « zone grise » ou « ia ». Applique la grille de `references/lecture-ia.md`. Le verdict est `"ia"`, `"humain"` ou `"incertain"`. « incertain » laisse le score heuristique décider. Ton avis prime sur l'heuristique, dans les deux sens. Réserve `"ia"` aux passages où plusieurs signes convergent, car un faux positif accuse quelqu'un à tort.

Pour plusieurs documents, regroupe les avis par nom de fichier : `{"copie1.docx": {"ia": {…}, "similitudes": {…}}, …}`.

### 5. Passe finale
```bash
python3 <skill>/scripts/analyser.py rapport.docx --sources refs/ --sources analyse_plagiat/sources_web \
    --web-hits analyse_plagiat/web_hits.json --avis analyse_plagiat/avis_claude.json --out analyse_plagiat
```
Si la ligne « À faire » signale de nouvelles reformulations (elles apparaissent quand on ajoute des sources web), juge-les et relance une fois.

### 6. Restituer
Réponds dans la langue de l'utilisateur, simplement, en commençant par ce qui compte :

1. **Les chiffres**, avec leur couleur : global, similitudes, IA, textes altérés, citations. Les seuils des similitudes suivent Compilatio (vert < 10 %, orange 10 à 24 %, rouge ≥ 25 %). Ceux de l'IA (20 et 40 %) viennent de sources non officielles : dis-le si on te le demande.
2. **Ce qui est solide** : les copies exactes, avec leur source et un exemple de passage ; les altérations (elles sont rarement accidentelles, mais un copier-coller depuis certains PDF peut produire des caractères invisibles).
3. **Ce qui est à interpréter** : les passages IA (avec ta raison), les reformulations, les pistes web non vérifiées.
4. **Ce que l'analyse ne couvre pas** : les sources non trouvées, la bibliographie exclue, un texte trop court pour l'IA (moins de 50 mots), la limite du détecteur IA sur les textes sobres.
5. Le chemin du rapport HTML. Envoie-le avec l'outil d'envoi de fichiers s'il existe (affichage `render`).

Un taux élevé n'est pas une accusation. Des citations correctement référencées, des définitions standard ou une bibliographie peuvent gonfler le score. À l'inverse, 0 % ne garantit pas l'originalité.

## Cas particuliers
- **Base de documents** : `--base DOSSIER --ajouter-base` range chaque texte analysé dans une base, comparée ensuite aux analyses suivantes. C'est l'équivalent de la bibliothèque de travaux de Compilatio, qui permet de repérer une copie de l'an dernier.
- **Plusieurs copies** : `analyser.py copies/*.docx` compare chaque copie aux autres. Les sources de type `croise` désignent un autre document du lot.
- **Réglages** : `--min-mots` (longueur minimale d'une copie exacte, 8 par défaut), `--n` (taille des empreintes, 5), `--garder-biblio`, `--seuils-sim 10,25`, `--seuils-ia 20,40`, `--requetes K`.
- **Autre langue que le français et l'anglais** : les similitudes et les altérations fonctionnent, mais l'heuristique IA n'a pas de liste de tics pour cette langue et reste prudente. Ta lecture compte davantage.

## Ce que ce skill ne fait pas
Il sert à vérifier, pas à contourner. Si on te demande de réécrire un texte pour qu'il échappe à Compilatio ou à un autre détecteur, dans le but de tromper un correcteur, refuse cette partie. Propose plutôt de citer correctement les sources, de reformuler avec attribution, ou d'aider l'auteur à écrire avec ses propres mots.

## Vérifier que le skill marche
```bash
python3 <skill>/tests/test_analyser.py
```
Le test recrée un rapport piégé (copie exacte, reformulation, citation, lettres cyrilliques, caractère invisible, texte blanc dans un .docx, paragraphe style ChatGPT, bibliographie) et vérifie que chaque piège est repéré.
