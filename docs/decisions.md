# Décisions

Chaque entrée dit ce qui a été choisi, pourquoi, et ce que ça coûte.

## Un compte seulement pour ceux qui ont des jeux ou qui invitent

Un compte à créer juste pour dire « je viens », c'est assez pour ne pas répondre. Un invité a donc un prénom, un pion et un cookie.

Le prix : s'il ouvre le lien depuis un autre téléphone, il est inconnu et répond une deuxième fois. L'hôte peut retirer le doublon. Sur iPhone, Safari copie ses cookies dans l'app au moment de l'installation (depuis iOS 17.2), puis les deux vivent séparément : l'écran `/installer` conseille donc de répondre ou de se connecter avant d'installer.

## Un invité apporte ses jeux pour une soirée

Sans compte, pas de collection. Un invité propose donc ses jeux à la soirée elle-même, et ils comptent dans le vote et les sacs comme les autres. S'il crée un compte sur le même téléphone, ils rejoignent sa collection.

Une fiche écrite par un invité reste dans sa soirée : n'importe qui peut ouvrir un lien, et le catalogue commun ne doit pas se remplir de fiches anonymes.

Le prix : à la soirée suivante, il les propose à nouveau.

## Une connexion par code, sans mot de passe

Rien à retenir, rien à voler, et pas d'écran « mot de passe oublié ». Un code plutôt qu'un lien : sur téléphone, le lien s'ouvre souvent dans le navigateur de la messagerie, pas là où on a commencé.

Le prix : sans envoi d'email, personne n'entre. Le serveur refuse donc de démarrer en production sans SMTP.

## Les votes des autres sont cachés jusqu'au sien

Sinon, tout le monde suit les deux premiers. Le contrôle est dans l'API.

## L'hôte choisit la date, pas le vote

Carton met en avant la date qui arrange le plus de monde, et l'hôte la confirme ou en prend une autre. Une date automatique pourrait tomber avant que tout le monde ait répondu, ou un soir sans la personne qu'on voulait voir.

Une fois la date choisie, chacun garde la réponse donnée pour ce jour-là : oui vient, peut-être hésite, non ne vient pas.

Le prix : si l'hôte oublie de trancher, la soirée n'a pas de date.

## Un lien WhatsApp plutôt que l'API WhatsApp Business

`wa.me` ouvre WhatsApp avec le message prêt, et la personne choisit à qui l'envoyer. C'est gratuit, sans validation de Meta, et rien ne part sans elle.

Le prix : Carton ne peut pas envoyer de rappel tout seul.

## Google Agenda par lien, les autres par fichier `.ics`

Aucune autorisation à demander sur le compte Google. Le fichier garde le même identifiant et un numéro de version, ce qui permet à beaucoup d'agendas de remplacer la soirée au lieu de la doubler.

Le prix : un changement d'heure n'arrive pas tout seul dans l'agenda. Un abonnement (`webcal`) le ferait, mais il ajoute un agenda entier au téléphone pour une seule soirée.

## TypeScript partout

Un seul langage et les mêmes outils pour l'API et l'app, qui partagent la définition des réponses : un champ renommé d'un côté se voit à la vérification de l'autre. Node exécute directement les fichiers `.ts`, donc il n'y a rien à compiler côté serveur. Hono sert les routes, et Zod contrôle la forme de ce qui arrive.

Le prix : une image plus lourde qu'un programme compilé, et quelques écritures de TypeScript interdites (`enum`, par exemple).

## SQL écrit à la main

Peu de tables, des requêtes précises : `pg` suffit. Les migrations sont dans le programme et s'appliquent au démarrage, une seule instance à la fois.

## Des boîtes dessinées quand il n'y a pas d'image

Les images de boîtes appartiennent aux éditeurs. Une fiche faite à la main reçoit une couverture dessinée à partir de son nom. Seules celles de BoardGameGeek s'affichent, depuis leur serveur et selon leurs conditions.

## Les pages publiques arrivent déjà écrites

Beaucoup de robots, surtout ceux des assistants IA, n'exécutent pas JavaScript et ne verraient qu'une page vide. Le contenu des trois pages publiques est donc produit à la compilation avec les composants de l'app, puis placé dans la page par le serveur. Voir [referencement.md](referencement.md).

Le prix : une étape de plus à la compilation, et un écran public doit pouvoir s'afficher sans données.

## Les limites d'essais sont en mémoire

Suffisant pour une instance. À déplacer dans PostgreSQL ou Redis si Carton tourne un jour sur plusieurs.

## Des fiches de score imprimées par le navigateur

La page d'impression est une page de l'app : rien à installer côté serveur, et le téléphone propose lui-même l'imprimante ou le PDF. Les lignes des jeux connus sont écrites à la main dans `api/src/domain/scores.ts`, d'après leurs règles ; les autres jeux ont une grille par manche, et les coopératifs une ligne par partie, gagnée ou perdue.

Aucune source libre ne donne ces lignes : l'API de BoardGameGeek ne les a pas, et les modèles des applications de score ne sont pas réutilisables. La personne qui possède un jeu écrit donc les siennes, qui passent devant celles de la liste et servent à tous ses invités.

## Des scores notés à plusieurs, case par case

Chaque case est enregistrée seule : deux personnes peuvent noter en même temps sans s'effacer. L'API fait les totaux, l'app les affiche. Ils ne désignent pas le gagnant, car dans certains jeux le plus petit score l'emporte : la personne le choisit, avec les totaux sous les yeux.

Le prix : une seule feuille par jeu et par soirée. Une revanche repart d'une feuille à vider, ou continue sur les manches suivantes.

Le prix : pour un jeu inconnu, quelqu'un doit recopier sa règle une fois.
