# Ce que l'on sait publiquement du fonctionnement de Compilatio

Synthèse établie en septembre 2026 à partir de l'aide en ligne de Compilatio, de ses pages produit et de guides d'universités. L'application (app.compilatio.net) demande un compte et n'a pas été inspectée. Les algorithmes internes ne sont pas publiés : tout ce qui suit décrit le **comportement observable**, pas le code.

Niveau de confiance :
- **[Confirmé]** : écrit par Compilatio ou par une documentation universitaire.
- **[Tiers]** : rapporté par un site non officiel.
- **[Déduit]** : interprétation de notre part.

## 1. Produits
- **Magister / Magister+** (enseignants) : similitudes, avec en plus, dans Magister+, les similitudes sémantiques et le détecteur d'IA. **Studium** (étudiants) : auto-vérification. **Copyright** : éditeurs. [Confirmé]

## 2. Similitudes
- Le document est comparé au **web**, à la **base de documents Compilatio** (travaux déjà analysés) et aux **bibliothèques de référence** de l'établissement. [Confirmé]
- Magister+ détecte les similitudes **syntaxiques** (copie exacte, légères reformulations) et **sémantiques** (reformulations profondes). [Confirmé]
- Les passages **traduits** (similitudes translingues) sont détectés et intégrés au score de textes suspects. [Confirmé]
- **Taux de similitudes** = part des mots du document qui se trouvent dans des passages similaires, rapportée au nombre total de mots. [Confirmé]
- **Couleurs par défaut** (modifiables) : vert < 10 %, orange 10 à 24 %, rouge ≥ 25 %. [Confirmé]
- **Textes entre guillemets** : repérés, affichés avec un cadre brun et un symbole, et **retirés du taux** de similitudes. [Confirmé]
- Taille maximale d'un document : 300 000 mots. [Confirmé]
- Longueur minimale d'une similitude et taille des empreintes : **non publiées**. Ici : 8 mots et 5 mots, réglables. [Déduit]

## 3. Détecteur d'IA
- C'est un **modèle de langage entraîné** à reconnaître les textes produits par IA. Il donne un **pourcentage de « texte potentiellement généré par IA »** et localise les passages. [Confirmé]
- Indices cités par Compilatio : structure et longueur des phrases, choix des mots, ton, nuances, **prévisibilité** de l'écriture. Des sites tiers évoquent aussi la perplexité, la régularité du rythme (« burstiness ») et les formulations passe-partout. [Confirmé / Tiers]
- Minimum : **50 mots**. Plus de 35 langues. [Confirmé]
- Fiabilité annoncée par Compilatio : **94 à 99 %** selon la langue, la longueur et le type de contenu ; **moins de 1 % de faux positifs**. Mesures faites sur environ 7 400 textes en 24 langues (moitié humains, moitié IA). Ce sont des chiffres du fournisseur, sans évaluation indépendante connue. [Confirmé comme affirmation]
- Compilatio précise que ce score **n'est pas une preuve** de l'usage d'une IA. [Confirmé]
- Seuils de couleur du score IA : 0-20 % vert (« probablement humain »), 20-40 % orange (« zone grise »), 40-100 % rouge. Rapportés par un site tiers (humaniseur.fr), **non confirmés** par Compilatio. [Tiers]
- Études indépendantes : les détecteurs d'IA en général pénalisent les auteurs non natifs et les styles très normés (faux positifs plus fréquents). [Confirmé, littérature générale, pas spécifique à Compilatio]

## 4. Textes altérés (« langues non reconnues »)
- Repère les manipulations invisibles à l'œil nu : lettres d'autres alphabets qui imitent le latin (par exemple « Ρ » grec pour « P »), espaces ou caractères blancs et invisibles insérés. [Confirmé]
- Méthode décrite : on analyse la langue du texte et on signale les passages dont la syntaxe s'écarte de la langue de base. [Confirmé]
- Un taux élevé ne prouve pas la triche : il faut examiner les passages. [Confirmé]

## 5. Rapport
- Score global de **textes suspects**, décomposé en similitudes, IA et langues non reconnues, plus les textes entre guillemets. [Confirmé]
- Le **global n'est pas la somme** des trois scores, car un même passage peut être à la fois similaire, IA et altéré (exemple : un article Wikipédia lui-même généré par IA). [Confirmé]
- Trois onglets : **Synthèse**, **Points d'intérêt** (passages surlignés, même couleur par source, bouton « comparer la source » côte à côte), **Sources de similitudes**. Filtre « Naviguer par » : similitudes, guillemets, langues non reconnues, IA. [Confirmé]
- Rapport PDF 2026 : similitudes en **surlignage**, autres détections en **soulignement**. [Confirmé]

## 6. Correspondance avec ce skill

| Compilatio | Ce skill | Écart |
|---|---|---|
| Recherche web automatique | Requêtes générées par le script, recherche faite par Claude (WebSearch/WebFetch) | Couverture limitée au nombre de requêtes et à l'accès web |
| Base de documents Compilatio | `--base` + `--ajouter-base` (base locale) | Base vide au départ |
| Bibliothèque de référence | `--sources` | Identique dans le principe |
| Similitudes syntaxiques | Empreintes de 5 mots + phrases de mêmes racines | Comparable pour les copies ; moins fin pour les légères retouches |
| Similitudes sémantiques | Paires candidates jugées par Claude | Dépend du jugement de Claude |
| Similitudes translingues | Traduction manuelle de la source par Claude | Pas automatique |
| Détecteur d'IA (modèle entraîné) | Heuristique de style + avis de Claude par passage | **Non calibré** ; rate les textes IA sobres |
| Langues non reconnues | Homoglyphes, invisibles, espaces exotiques, lettres espacées, texte blanc/masqué/minuscule (.docx) | Couvre les techniques connues ; pas d'analyse statistique de la langue |
| Guillemets exclus du taux | Oui (« », “ ”, "", au moins 3 mots) | — |
| Rapport 3 onglets + comparaison | Rapport HTML : Synthèse, Points d'intérêt, Sources, Comparaisons, IA, Altérations | — |

## Sources consultées
- Aide Compilatio : « How reliable is the Compilatio AI detector? », « How should the percentage of texts potentially generated by AI in Compilatio Magister+ be interpreted? », « Why isn't the overall percentage of suspicious texts equal to the sum of the 3 scores? », « How to interpret the similarity score (colour and percentage) », « Les logiciels Compilatio détectent-ils les similitudes translingues ? », « Maximum number of words to analyze a document » (support.compilatio.net)
- Pages Compilatio : détecteur d'IA, détection des similitudes, détection des textes altérés, blog « nouveau rapport 2026 » (compilatio.net)
- Documentation Université de Strasbourg : « Lecture et interprétation des résultats d'analyse » (documentation.unistra.fr)
- Tiers : humaniseur.fr (seuils IA), arXiv 2608.26710 (faux positifs chez les auteurs non natifs)
