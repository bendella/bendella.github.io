/**
 * 25 textes originaux pour l’étude maison. Chaque texte est écrit pour ce test.
 * Les catégories décrivent l’intention de rédaction, pas un verdict de l’outil.
 */
export const TEXTES = [
  {
    id: "H1",
    categorie: "humain",
    titre: "Devoir d’étudiant sur une sortie de terrain",
    texte: `Mardi, on est partis à 7 h 10 parce que le car avait du retard. J’avais oublié le carnet, donc j’ai noté les hauteurs d’eau sur mon téléphone, ce qui n’était pas pratique avec les gants. Le ruisseau était plus bas que la semaine dernière. On a mesuré trois points, pas cinq, faute de temps.

Au deuxième point, la berge s’était effondrée sur un mètre. Le professeur a dit de ne pas descendre. J’ai pris la photo depuis le chemin. Le chiffre que j’ai noté, 18 cm, est une estimation : la règle était trop courte et le fond était vaseux.

Je ne sais pas encore si l’écart vient de la pluie de dimanche ou d’un prélèvement en amont. Il faudra comparer avec le relevé de la mairie. Pour le compte rendu, je garderai les heures exactes et je dirai clairement ce qui n’a pas été mesuré.`,
  },
  {
    id: "H2",
    categorie: "humain",
    titre: "Note technique sur un disjoncteur",
    texte: `Le disjoncteur du tableau B a déclenché deux fois jeudi, vers 14 h et vers 16 h 40. À chaque fois, la charge était la même : le four et le compresseur ensemble. La mesure au pied du tableau donnait 31 A, alors que le calibre est 32 A. Ce n’est pas une surcharge franche.

J’ai ouvert le capot. La borne de phase était tiède, pas brûlée. Le serrage a été repris à 2,5 N·m. Après cela, l’essai à vide n’a rien donné d’anormal. Le déclenchement de 16 h 40 reste inexpliqué si le serrage était déjà le seul défaut.

Proposition : laisser le four seul pendant une demi-journée, puis relancer le compresseur. Si le déclenchement revient, changer le disjoncteur et garder l’ancien pour voir le bilame. Ne pas augmenter le calibre sans revoir la section du câble.`,
  },
  {
    id: "H3",
    categorie: "humain",
    titre: "Brève de presse locale",
    texte: `La bibliothèque de quartier fermera du 4 au 8 janvier. Les agents rangent le fonds jeunesse, déplacé au premier étage depuis la fuite de novembre. Les retours restent possibles dans la boîte, à gauche de la porte.

La responsable, jointe vendredi, précise que les ateliers du mercredi reprennent le 13. « On a perdu deux étagères, pas les livres », dit-elle. Une trentaine d’albums ont séché chez un relieur. Ils reviendront avec une cote à part, pour qu’on voie lesquels ont pris l’eau.

Les horaires habituels, 10 h–18 h, ne changent pas après la réouverture. Le prêt de liseuses est suspendu jusqu’à nouvel ordre : deux appareils étaient dans le local touché.`,
  },
  {
    id: "H4",
    categorie: "humain",
    titre: "Billet de blog informel",
    texte: `Bon. J’ai encore raté le pain. Trop d’eau, pas assez de temps, et j’ai ouvert le four trop tôt pour « juste voir ». La croûte a fait pschitt et le milieu est resté collant. Franchement, je pensais que la recette de ma tante était infaillible. Elle ne l’est pas quand on change de farine sans le dire.

Du coup j’ai pesé le deuxième essai. 500 g de farine, 340 g d’eau, 10 g de sel, un peu de levain gardé au frais depuis lundi. Ça a levé moins haut, mais ça se coupe. Le goût est plus acide. Je préfère ça au premier, même s’il est moins joli.

Si vous essayez, ne copiez pas mon premier four. Attendez que la lame ressorte propre. Et notez la température de la pièce : chez moi il faisait 19 °C, pas 24.`,
  },
  {
    id: "H5",
    categorie: "humain",
    titre: "Courrier administratif",
    texte: `Madame, Monsieur,

Je vous écris au sujet du dossier 1842, déposé le 12 novembre pour le remplacement d’un compteur. Le courrier du 28 novembre demande une attestation de domicile. Je l’ai envoyée le 2 décembre, en recommandé. À ce jour, le suivi indique seulement « pièce reçue », sans date de passage.

Pouvez-vous me dire si le dossier est complet, et sinon quelle pièce manque encore ? Je suis joignable le matin avant 9 h. Le compteur actuel bloque le chauffe-eau dès que la plaque et le four marchent ensemble. Ce n’est pas urgent au sens d’une panne totale, mais la situation dure depuis trois semaines.

Je vous remercie de votre réponse.

Cordialement.`,
  },
  {
    id: "H6",
    categorie: "humain",
    titre: "Court texte littéraire original",
    texte: `La cuisine sentait le café froid. Personne n’avait rincé la cafetière, et la trace brune sur l’émail tenait comme une petite carte. Elle a ouvert la fenêtre. En bas, le voisin rangeait des cageots, lentement, comme s’il comptait les fruits deux fois.

Elle n’attendait personne. Pourtant elle a mis deux tasses. L’une est restée vide jusqu’au soir. Quand la lumière a baissé, elle a jeté le café, lavé la tasse vide, et laissé l’autre sur l’égouttoir, retournée, pour qu’on ne voie pas le fond.

Plus tard, dans l’escalier, elle a croisé le voisin. Il a dit que les oranges étaient trop chères cette semaine. Elle a répondu que oui. Ils n’ont pas parlé de la fenêtre ouverte.`,
  },
  {
    id: "H7",
    categorie: "humain",
    titre: "Cahier de laboratoire",
    texte: `Essai 3, solution à 0,2 mol/L. Le pH-mètre affichait 4,8 au départ, puis 4,6 après cinq minutes. Je ne sais pas si c’est la sonde ou la solution. J’ai rincé à l’eau distillée et recommencé : 4,7. Écart faible, mais pas nul.

La température de la pièce était 21 °C. Le flacon n’était pas au bain. Pour l’essai 4, je mettrai le flacon 10 minutes dans le bain à 25 °C avant de mesurer, sinon on compare des choses différentes.

Déchet : le bécher 2 a été vidé dans le bidon acides, pas dans l’évier. Étiquette refaite, l’ancienne était illisible. Rien d’autre à signaler. Le cahier de la paillasse voisine indique un pH de 5,1 sur un lot différent : ne pas mélanger les deux séries.`,
  },
  {
    id: "H8",
    categorie: "humain",
    titre: "Compte rendu d’entretien oral",
    texte: `Entretien avec le gardien, 16 décembre, 11 h. Il dit que la porte du local vélo ferme mal depuis la tempête. Il a mis une cale. Les vélos sont encore là le matin, donc pour lui ce n’est pas un vol, juste une porte qui bat.

Il n’a pas le nom de l’entreprise qui a posé la serrure. Il pense que c’était « ceux de l’an dernier », sans plus. Je lui ai demandé une photo de la gâche. Il l’enverra, s’il pense à recharger son téléphone.

À vérifier : le registre des interventions. La dernière ligne lisible date d’octobre. Le reste est au crayon, presque effacé. Je n’ai pas conclu. Il faut la photo et le registre, pas seulement cet entretien.`,
  },
  {
    id: "A1",
    categorie: "ia",
    titre: "Texte au rythme régulier et aux formules passe-partout",
    texte: `Il est important de noter que la transition numérique joue un rôle crucial dans le paysage actuel. De plus, il convient de souligner que les organisations doivent s’adapter de manière significative. En outre, cette évolution ouvre la voie à une approche holistique. Par ailleurs, il est essentiel de comprendre les enjeux majeurs de cette transformation.

Dans un monde en constante évolution, la collaboration joue un rôle essentiel. Ainsi, les équipes peuvent favoriser ainsi l’efficacité. En effet, cela permet de mieux comprendre les défis considérables. Néanmoins, il convient de rappeler que chaque contexte reste particulier. Toutefois, une vision globale et intégrée reste nécessaire.

En conclusion, il est important de souligner que ces pratiques s’inscrivent dans une démarche durable. En somme, elles constituent un véritable levier. Finalement, cela témoigne d’une dynamique positive. En résumé, il est crucial de noter que le chemin reste ouvert.`,
  },
  {
    id: "A2",
    categorie: "ia",
    titre: "Présentation générique d’un outil",
    texte: `À l’ère du numérique, il est important de noter que les outils d’aide à la rédaction jouent un rôle crucial. De plus, ils offrent un large éventail de fonctions. En outre, ils permettent ainsi de renforcer la productivité. Par ailleurs, il convient de souligner leur place dans l’écosystème actuel.

Dans une société de plus en plus connectée, ces outils jouent un rôle majeur. Ainsi, les utilisateurs peuvent optimiser ainsi leur travail. En effet, cela souligne une évolution durable. Cependant, il est essentiel de rappeler les limites. Néanmoins, une approche globale reste utile.

En conclusion, il convient de noter que l’usage responsable s’inscrit dans une logique claire. En somme, cela témoigne d’un réel atout. Finalement, il est important de comprendre ces enjeux. En résumé, la voie reste ouverte.`,
  },
  {
    id: "A3",
    categorie: "ia",
    titre: "Texte scolaire très lisse",
    texte: `Il est essentiel de noter que l’éducation joue un rôle crucial dans le paysage actuel. De plus, il convient de souligner l’importance des méthodes actives. En outre, ces méthodes ouvrent la voie à une meilleure compréhension. Par ailleurs, il est important de rappeler les enjeux majeurs.

Dans un contexte en constante évolution, l’enseignant joue un rôle central. Ainsi, les élèves peuvent favoriser ainsi l’autonomie. En effet, cela permet de mieux appréhender les notions. Toutefois, il convient de préciser que chaque classe est différente. Néanmoins, une vision holistique reste souhaitable.

En conclusion, il est important de souligner que ces pratiques s’inscrivent dans une démarche cohérente. En somme, elles constituent un véritable pilier. Finalement, cela témoigne d’un progrès réel. En résumé, il est crucial de noter que le travail continue.`,
  },
  {
    id: "A4",
    categorie: "ia",
    titre: "Note d’entreprise générique",
    texte: `Il est important de noter que l’innovation joue un rôle crucial dans l’écosystème économique. De plus, il convient de souligner la place des synergies. En outre, ces synergies ouvrent la voie à une croissance durable. Par ailleurs, il est essentiel de comprendre les défis considérables.

Dans un monde en perpétuelle évolution, le client joue un rôle central. Ainsi, les équipes peuvent renforcer ainsi la collaboration. En effet, cela permet d’optimiser ainsi la performance. Cependant, il convient de rappeler les contraintes. Néanmoins, une approche globale et intégrée reste nécessaire.

En conclusion, il est important de noter que cette stratégie s’inscrit dans une dynamique claire. En somme, elle constitue un véritable moteur. Finalement, cela témoigne d’une volonté partagée. En résumé, il est crucial de souligner que le suivi continue.`,
  },
  {
    id: "A5",
    categorie: "ia",
    titre: "Texte sur l’environnement, formules répétées",
    texte: `Il est crucial de noter que la biodiversité joue un rôle essentiel dans le paysage actuel. De plus, il convient de souligner les enjeux majeurs. En outre, la protection ouvre la voie à un avenir durable. Par ailleurs, il est important de comprendre les défis considérables.

Dans une société en constante évolution, chaque geste joue un rôle majeur. Ainsi, les citoyens peuvent favoriser ainsi la durabilité. En effet, cela permet de mieux comprendre les impacts. Toutefois, il convient de rappeler les limites locales. Néanmoins, une vision holistique reste utile.

En conclusion, il est important de souligner que ces actions s’inscrivent dans une démarche collective. En somme, elles constituent un véritable levier. Finalement, cela témoigne d’un engagement réel. En résumé, il est essentiel de noter que l’effort continue.`,
  },
  {
    id: "A6",
    categorie: "ia",
    titre: "Texte sur la santé, connecteurs en tête",
    texte: `Il est important de noter que la prévention joue un rôle crucial dans le paysage sanitaire. De plus, il convient de souligner l’accès aux soins. En outre, cet accès ouvre la voie à une meilleure prise en charge. Par ailleurs, il est essentiel de comprendre les enjeux majeurs.

Dans un contexte en constante évolution, le soignant joue un rôle central. Ainsi, les équipes peuvent renforcer ainsi la coordination. En effet, cela permet d’optimiser ainsi le suivi. Cependant, il convient de rappeler les inégalités. Néanmoins, une approche globale reste nécessaire.

En conclusion, il est important de noter que ces mesures s’inscrivent dans une logique de santé publique. En somme, elles constituent un véritable pilier. Finalement, cela témoigne d’une attention réelle. En résumé, il est crucial de souligner que le travail continue.`,
  },
  {
    id: "A7",
    categorie: "ia",
    titre: "Texte sur la ville, phrases de longueur proche",
    texte: `Il est essentiel de noter que la mobilité joue un rôle crucial dans le paysage urbain. De plus, il convient de souligner la place des transports. En outre, ces transports ouvrent la voie à une ville plus fluide. Par ailleurs, il est important de comprendre les défis majeurs.

Dans un monde en constante évolution, le piéton joue un rôle central. Ainsi, les habitants peuvent favoriser ainsi les trajets courts. En effet, cela permet de mieux appréhender les usages. Toutefois, il convient de rappeler les contraintes locales. Néanmoins, une vision globale et intégrée reste utile.

En conclusion, il est important de souligner que ces choix s’inscrivent dans une démarche durable. En somme, ils constituent un véritable atout. Finalement, cela témoigne d’une attention partagée. En résumé, il est crucial de noter que le chantier continue.`,
  },
  {
    id: "A8",
    categorie: "ia",
    titre: "Texte sur la lecture, même moule",
    texte: `Il est important de noter que la lecture joue un rôle crucial dans le paysage culturel. De plus, il convient de souligner la place des bibliothèques. En outre, ces lieux ouvrent la voie à une pratique régulière. Par ailleurs, il est essentiel de comprendre les enjeux majeurs.

Dans une société en constante évolution, le livre joue un rôle central. Ainsi, les lecteurs peuvent renforcer ainsi leur attention. En effet, cela permet de mieux comprendre les textes. Cependant, il convient de rappeler les inégalités d’accès. Néanmoins, une approche holistique reste souhaitable.

En conclusion, il est important de noter que ces actions s’inscrivent dans une démarche éducative. En somme, elles constituent un véritable levier. Finalement, cela témoigne d’un intérêt réel. En résumé, il est crucial de souligner que l’effort continue.`,
  },
  {
    id: "X1",
    categorie: "hybride",
    titre: "Brouillon au style lisse, puis repris à la main",
    texte: `Il est important de noter que le stage m’a appris des choses. Enfin, pas seulement. Le premier jour, j’ai surtout regardé, parce que je ne savais pas où poser les outils. De plus, l’équipe allait vite. Moi, j’ai mis vingt minutes à trouver le bon tournevis.

En outre, on m’a confié le relevé des températures. J’ai noté 41 °C sur le moteur du fond, et 36 °C sur les deux autres. Le chef a dit que 41, ce n’était pas normal, mais il voulait une deuxième mesure avant d’ouvrir. Je l’ai refaite à 15 h : 42 °C. Là, il a arrêté la machine.

En conclusion, je ne dirais pas que j’ai tout compris. J’ai compris qu’une mesure seule ne suffit pas, et qu’il faut l’heure à côté du chiffre. Le reste, je le relirai avec le carnet.`,
  },
  {
    id: "X2",
    categorie: "hybride",
    titre: "Français juridique très normé",
    texte: `Le présent courrier a pour objet de vous notifier la décision relative à la demande enregistrée sous le numéro 77-204. Conformément aux dispositions applicables, le délai de recours est de deux mois à compter de la réception. Le silence gardé pendant ce délai ne vaut pas acceptation, sauf texte contraire.

Les pièces produites ont été examinées. Il ressort du dossier que l’attestation jointe ne comporte pas la mention exigée à l’article visé par le formulaire. En conséquence, la demande ne peut être regardée comme complète. Un complément peut être adressé dans un délai de quinze jours.

La présente notification ne préjuge pas du fond. Elle indique seulement l’état de l’instruction. Vous pouvez consulter le dossier aux heures d’ouverture, sur rendez-vous. Toute correspondance doit rappeler le numéro indiqué en tête.`,
  },
  {
    id: "X3",
    categorie: "hybride",
    titre: "Texte surtout fait de puces",
    texte: `Points relevés pendant la visite :

- porte du local vélo : gâche tordue, cale en place ;
- éclairage du couloir : deux tubes sur quatre fonctionnent ;
- fuite sous l’évier du premier : seau déjà plein à moitié ;
- extincteur du rez-de-chaussée : contrôle daté de mars 2025 ;
- registre : dernière ligne complète en octobre.

À faire avant vendredi : photo de la gâche, appel au plombier, remplacement des tubes. Ne pas repeindre avant que la fuite soit sèche. Le gardien n’a pas la clé du local technique. Il faudra la demander au syndic, par écrit, avec le numéro du lot.`,
  },
  {
    id: "X4",
    categorie: "hybride",
    titre: "Texte court, moins de cent mots",
    texte: `Le colis est arrivé mardi, avec un coin écrasé. J’ai photographié le carton avant de l’ouvrir. À l’intérieur, la tasse était fêlée. Le bon de livraison ne mentionne aucun dommage. J’ai écrit au vendeur le jour même. Pas encore de réponse. Je garde le carton et la tasse.`,
  },
  {
    id: "X5",
    categorie: "hybride",
    titre: "Texte avec caractères de largeur nulle",
    texte: `Le rapport de visite tient en une page. La pompe a démarré à 8 h 12 et s’est arrêtée à 8 h 19, sans alarme. Le technicien a noté une vibration légère, puis plus rien après le resserrage du collier. Il faudra revenir dans un mois, pas avant, sauf bruit nouveau.

La phrase suivante contient des caractères invisibles entre quelques lettres : la me\u200bsure a été re\u200bfaite à froid, et le chiffre est resté le même. Rien d’autre n’a été changé sur la ligne. Le compte rendu sera relu par la personne qui a fait la première mesure.`,
  },
  {
    id: "X6",
    categorie: "hybride",
    titre: "Texte humain avec quelques formules toutes faites",
    texte: `Il est important de noter que la réunion a commencé en retard. Pas de beaucoup : douze minutes. Trois personnes manquaient, dont celle qui avait le tableau des coûts. On a donc parlé du calendrier, pas des chiffres. J’ai trouvé ça frustrant, mais au moins le compte rendu sera court.

De plus, la salle n’avait pas de prise libre. Le vidéoprojecteur est resté éteint. Quelqu’un a lu les points sur son téléphone, ce qui a ralenti tout le monde. En conclusion, on se revoit jeudi, avec le tableau, et on ne rediscute pas le calendrier déjà accepté.

Je garde une question : qui prévient les absents ? Personne ne l’a noté. Je l’écris ici pour ne pas l’oublier.`,
  },
  {
    id: "X7",
    categorie: "hybride",
    titre: "Consigne très courte, sous le seuil de calcul",
    texte: `Apporter le dossier lundi. Ne pas oublier la photo. Signer en bas.`,
  },
  {
    id: "X8",
    categorie: "hybride",
    titre: "Texte traduit, phrases calquées",
    texte: `Dans l’ordre de discuter le problème, nous devons d’abord regarder les faits qui sont disponibles. Le système a été installé en 2019, et depuis ce temps il y a eu quatre arrêts. Chaque arrêt a été noté, mais les notes ne sont pas dans le même format. Cela rend la comparaison difficile.

Il est aussi nécessaire de dire que les pièces de rechange ne sont pas toujours en stock. Quand une pièce manque, l’équipe attend, parfois deux jours. Cette attente n’est pas écrite dans le tableau principal. Elle apparaît seulement dans les courriels. Pour une décision, il faudra réunir ces courriels et le tableau, sinon le chiffre des arrêts restera incomplet.`,
  },
  {
    id: "X9",
    categorie: "hybride",
    titre: "Copie d’étudiant avec citations et avis",
    texte: `Le chapitre commence par une définition que je ne reprends pas telle quelle. L’auteur écrit : « la mesure n’a de sens qu’avec son incertitude ». Je suis d’accord pour ce devoir, parce que nos règles n’avaient pas toutes la même précision. Deux groupes ont noté 12,4 et 13,1 pour la même longueur. L’écart est petit, mais il existe.

Je ne pense pas que l’un des groupes ait triché. Je pense que l’un a lu au millimètre et l’autre au demi-centimètre. Pour la suite, je propose d’écrire l’instrument à côté du résultat. Sans cela, la moyenne des deux chiffres donne une fausse impression de précision.

La bibliographie du cours sera citée à la fin. Ici, je ne fais que dire ce que j’ai vu pendant la séance, et ce que je n’ai pas pu vérifier.`,
  },
];
