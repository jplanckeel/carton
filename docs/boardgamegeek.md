# Brancher BoardGameGeek

Sans jeton, Carton marche avec les fiches faites à la main et celles déjà créées par le groupe. Avec, on trouve presque n'importe quel jeu par son nom.

1. Demande un accès sur https://boardgamegeek.com/applications. Il faut décrire l'app et attendre la validation.
2. Mets le jeton dans `BGG_TOKEN` et redémarre. En ligne, c'est une variable d'environnement. Sur ta machine, écris `BGG_TOKEN=…` dans un fichier `.env.local` à la racine : `task dev` le lit, et git l'ignore.

## Leurs conditions

- Usage **non commercial** seulement. Pour une app payante ou avec de la publicité, il faut une licence.
- Une app publique doit montrer leur logo « Powered by BGG », avec un lien. Carton affiche pour l'instant un lien en texte (`BggCredit` dans `web/src/pages/game.tsx`) : **remplace-le par leur logo officiel avant d'ouvrir au public.**
- Les appels partent du serveur, espacés et gardés en mémoire 24 heures. Une fiche importée reste ensuite dans la base.
- Leurs données ne doivent pas être modifiées. Les images s'affichent entières, jamais recadrées.

Relis leurs conditions avant l'ouverture : elles peuvent avoir changé.

## Ce que l'import remplit

Le nom, les nombres de joueurs (dont le nombre idéal voté par leur communauté), la durée, l'âge, la difficulté, l'image, la note de leur communauté. Le genre et les mots-clés (« Bluff », « Dés »…) sont déduits de leurs catégories et mécaniques : la correspondance est dans `TAG_SOURCES` (`api/src/bgg.ts`). Leur description n'est pas reprise : leurs conditions interdisent de la modifier, donc de la couper ou de la traduire. L'accroche et les règles restent vides, et chaque propriétaire peut les écrire pour ses amis depuis la fiche du jeu.

Les fiches importées avant l'arrivée des mots-clés et de la note sont complétées au démarrage, une toutes les deux secondes. La note n'est pas rafraîchie ensuite.

Des fiches liées à BoardGameGeek n'ont pas de couverture ? `task bgg` les ajoute, sans toucher au reste de la fiche.

## Les codes-barres

L'API de BoardGameGeek ne propose pas de recherche par code-barres. Celui d'une boîte sert donc à retrouver une fiche déjà créée dans Carton. L'appareil photo le lit quand le navigateur sait le faire, surtout sur Android ; ailleurs, on tape les chiffres.
