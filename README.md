<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/sacajou-logo-nuit.svg" />
    <img src="brand/sacajou-logo.svg" alt="Sacajou" height="90" />
  </picture>
</p>

Sacajou organise les soirées jeux de société : on met ses jeux en commun, tout le monde vote, et l'app dit à quoi on joue et qui ramène quoi.

![L'invitation, le vote, le programme et les sacs](docs/captures.jpg)

## Ce que ça fait

- **Une ludothèque partagée.** Chacun range ses jeux dans son compte et les partage avec sa bande. On cherche en écrivant « rigolo à 6 en 30 min ».
- **Un lien par soirée.** L'hôte l'envoie sur WhatsApp. Les invités répondent, choisissent un pion et votent sans créer de compte.
- **Un vote sur la date.** L'hôte propose jusqu'à huit dates, chacun répond oui, peut-être ou non, et l'hôte retient la meilleure.
- **Un programme automatique.** Il tient compte des votes, du nombre de joueurs, de la durée et des envies, puis limite le nombre de personnes qui portent des boîtes.
- **Qui ramène quoi.** Si quelqu'un annule, tout se recalcule. La liste part sur WhatsApp, pour le groupe ou personne par personne.
- **L'agenda.** Google Agenda, Outlook, ou un fichier `.ics` pour l'iPhone et les autres.
- **Les fiches de score.** Une par jeu du programme, à imprimer avec les noms des joueurs. Les jeux connus ont leurs propres lignes.
- **Les scores dans l'app.** Le soir même, chacun note les points sur son téléphone et les totaux se font tout seuls.
- **Le soir même.** La partie en cours, la suivante, et qui a gagné.

L'app s'installe sur l'écran d'accueil et suit le mode nuit du téléphone.

## Démarrer

Il faut Node 24 (ou 22.18 au moins), [Task](https://taskfile.dev/docs/installation) et Docker (pour la base). Sur Mac : `brew install go-task`. Partout : `npm install -g @go-task/cli`.

```sh
task install
task demo     # une soirée fictive, avec 12 jeux inventés
task dev      # http://localhost:5173
```

Connecte-toi avec `demo@carton.local` : en développement, le code s'affiche à l'écran. L'invitation de démo est sur http://localhost:5173/s/demo-soiree-jeux, à ouvrir dans une fenêtre privée pour jouer un invité.

Pour ne plus avoir à te connecter, écris `DEV_USER=demo@carton.local` (ou ton email) dans un fichier `.env.local` à la racine, puis relance `task dev`. Tous les navigateurs ouvrent alors ce compte : enlève la ligne pour jouer un invité. Hors développement, l'API refuse de démarrer avec cette variable.

| Commande | Effet |
| --- | --- |
| `task check` | format, types et règles de code |
| `task test` | tests de l'API (sur une vraie base) et de l'app |
| `task e2e` | une soirée entière dans un navigateur |
| `task essai` | l'app compilée et installable, sur http://localhost:8080 |
| `task build` | l'image Docker |

## Essayer l'installation

Une app web ne s'installe qu'en HTTPS ou sur `localhost`, et pas avec `task dev`, qui ne la compile pas. Lance `task essai`, puis :

- **Sur ton ordinateur** : ouvre http://localhost:8080 dans Chrome ou Edge et installe.
- **Sur un téléphone ou une tablette Android** : active le débogage USB, branche l'appareil, ouvre `chrome://inspect/#devices` dans Chrome sur l'ordinateur, puis **Port forwarding** : port `8080` vers `localhost:8080`. Ouvre ensuite http://localhost:8080 sur l'appareil.
- **Sur iPhone et iPad** : attends que le site soit en ligne, en HTTPS.

Une fois en ligne, l'écran `/installer` donne la marche à suivre selon l'appareil.

## Mettre en ligne

Sacajou est une seule image Docker et une base PostgreSQL. La marche à suivre avec Dokploy et Brevo est dans [docs/deploiement.md](docs/deploiement.md).

## Comprendre le code

Tout est en TypeScript : l'API avec Hono et PostgreSQL dans `api/`, l'app React dans `web/`.

- [docs/architecture.md](docs/architecture.md) : les dossiers, le trajet d'une demande, le calcul du programme.
- [docs/decisions.md](docs/decisions.md) : les choix faits et pourquoi.
- [docs/boardgamegeek.md](docs/boardgamegeek.md) : brancher la recherche de jeux, et ses conditions.
- [docs/feuille-de-route.md](docs/feuille-de-route.md) : ce qui reste avant l'ouverture au public, et la suite.

## Licence

Aucune licence n'est choisie pour l'instant : par défaut, tous les droits sont réservés. La police Gabarito est sous licence SIL Open Font (`api/src/share/fonts/OFL.txt`).
