# Carton

App web mobile de soirées jeux de société. Tout est en TypeScript : API (Hono, PostgreSQL) dans `api/`, app React installable dans `web/`.

## Commandes

```sh
task dev      # base, API (8080) et app (5173)
task demo     # données fictives, compte demo@carton.local
task check    # à lancer avant chaque commit
task test     # Vitest : API sur PostgreSQL, puis app
task e2e      # parcours complet dans un navigateur
```

## Règles du projet

- Interface, commentaires, messages d'erreur, docs et commits en français. Identifiants en anglais.
- L'app tutoie. Phrases courtes, boutons avec un verbe, erreurs qui disent quoi faire. Pas de tiret cadratin.
- Une personne est un pion, un jeu est une boîte. L'épaisseur d'une boîte dit la durée du jeu.
- Une seule action principale par écran : `Primary` dans `web/src/ui/kit.tsx`.
- Textes, arrondis et ombres : ceux de `web/src/styles.css` (`text-title`, `rounded-row`…). Ceux de Tailwind (`text-lg`, `rounded-3xl`) n'existent plus : `web/src/design.test.ts` les signale.
- Couleurs : variables de `web/src/styles.css`, jamais de code hexadécimal dans un écran, sauf les couleurs d'un jeu ou d'un pion. Tout doit marcher de nuit.
- Le calcul du programme est dans `api/src/domain/planner.ts`, sans base ni web. Toute évolution commence par un test.
- L'app ne recalcule rien : elle affiche ce que renvoie l'API.
- Node exécute l'API sans compilation : imports avec l'extension `.ts`, et ni `enum` ni propriétés déclarées dans un constructeur.

## Ce qui ne doit pas casser

- Un invité répond et vote **sans compte**. Son cookie le reconnaît quand il revient.
- L'avis des autres reste caché tant qu'on n'a pas voté. C'est l'API qui le garantit, pas l'app.
- L'adresse n'est visible que par l'hôte et ceux qui viennent. Elle n'apparaît jamais dans l'aperçu du lien.
- Recalculer un programme figé redonne le même ordre.
- Les liens `/s/…` et `/g/…` sont secrets : masqués dans le journal, hors des moteurs de recherche.

## Où ranger

- Nouvelle route : `api/src/http/`, avec un test dans `api/test/api.test.ts`.
- Nouvelle table : un fichier numéroté dans `api/src/store/migrations/`. Ne jamais modifier une migration publiée.
- Nouveau champ renvoyé : `api/src/types.ts`, que l'app importe aussi.
- Nouvel écran : `web/src/pages/`, et sa route dans `web/src/router.tsx`.
