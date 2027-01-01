# Architecture

```mermaid
flowchart LR
  T[Téléphone] -->|/ /jeux /s/…| G[Serveur Node]
  W[WhatsApp] -->|aperçu du lien| G
  A[Agenda] -->|agenda.ics| G
  G --> P[(PostgreSQL)]
  G -->|codes de connexion| B[Brevo]
  G -.->|facultatif| BGG[BoardGameGeek]
```

Un seul programme sert tout : l'API, les liens de partage et l'app compilée. Il n'y a donc qu'une image à déployer et aucun réglage CORS.

## Les dossiers

| Dossier | Rôle |
| --- | --- |
| `api/src/main.ts` | démarrage ; `main.ts demo` remplit la base, `main.ts health` sert de sonde |
| `api/src/site.ts` | nom du site et textes publics, partagés avec l'app |
| `api/src/types.ts` | formes des réponses, partagées avec l'app |
| `api/src/domain` | les règles : programme, sacs, nombre de joueurs, meilleure date. Ni base ni web |
| `api/src/store` | requêtes SQL et migrations, appliquées au démarrage |
| `api/src/http` | routes, comptes, invités, limites, service de l'app |
| `api/src/share` | fichier d'agenda et image d'aperçu |
| `api/src/bgg.ts`, `mail.ts` | services extérieurs |
| `web/src/lib` | appels à l'API, dates, recherche, textes de partage |
| `web/src/ui` | pions, boîtes en volume, boutons, panneaux |
| `web/src/pages` | un fichier par écran |
| `brand` | logo, et le script qui produit toutes les icônes |

## Qui est la personne en face ?

- **Un compte** : cookie `carton_session`, 90 jours. On entre avec un code à six chiffres reçu par email, valable 10 minutes et 5 essais.
- **Un invité** : cookie `carton_invite`, un an, posé quand il répond. S'il crée un compte plus tard sur le même téléphone, ses soirées et les jeux qu'il a apportés le suivent.

La base ne garde que l'empreinte des cookies et des codes, jamais leur valeur.

## Le calcul du programme

`buildPlan` part des jeux des personnes qui ont confirmé.

1. **Garder** ceux qui se jouent au nombre prévu et tiennent dans la durée maximale d'une partie. Le nombre prévu est celui de l'hôte, moins les absents, et jamais moins que les présents.
2. **Noter** : très envie vaut 3, ça me va 1, pas ce soir −4. Un refus pèse plus qu'une envie, pour éviter les jeux qui divisent. L'envie du soir, le genre choisi par l'hôte et le nombre idéal de joueurs départagent.
3. **Remplir** jusqu'à quatre jeux, avec 5 minutes entre deux parties, une pause d'un quart d'heure après la deuxième et 20 minutes de marge.
4. **Ordonner** : le plus court d'abord, puis du plus long au plus court.
5. **Répartir** : chercher le plus petit groupe d'invités qui possède tous les jeux absents de chez l'hôte.

L'hôte peut remplacer un jeu ; son choix est gardé et seul ce qui devient impossible est complété. À la première partie terminée, le programme se fige.

## Le choix de la date

Tant que le vote est ouvert, `events.picking_date` est vrai, les choix sont dans `event_dates`, et `starts_at` porte la première date, à titre provisoire. L'API renvoie `dates`, qui vaut `null` dès que la date est fixée. Il n'y a alors ni agenda, ni programme à l'écran, et l'adresse reste cachée aux invités.

`bestDate` désigne la favorite : un oui vaut 2, un peut-être 1, puis le plus de oui, puis la date la plus proche.

## Rafraîchissement

L'app redemande la soirée toutes les 15 secondes quand elle est à l'écran. C'est simple, et suffisant pour une dizaine de personnes. Chaque action renvoie la soirée à jour, donc celle qui agit voit le résultat tout de suite.
