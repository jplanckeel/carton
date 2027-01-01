// Ce que le site dit de lui-même aux moteurs de recherche et aux assistants.
// L'app importe aussi ce fichier : pas de base, pas de Node ici.

/** Le nom du site. Le changer ici change les titres, les aperçus et l'app installée. */
export const NAME = 'Sacajou'

/** Ce qu'est le site, en une phrase qui se comprend hors contexte. */
export const SUMMARY = `${NAME} est une application web en français pour organiser une soirée jeux de société entre amis : les invités votent pour les jeux, et l’app dit à quoi on joue et qui apporte quoi.`

export interface PublicPage {
  path: string
  title: string
  description: string
}

/** Les seules pages proposées aux moteurs de recherche. Tout le reste est privé. */
export const PAGES: readonly PublicPage[] = [
  {
    path: '/',
    title: `${NAME} : organise ta soirée jeux de société`,
    description:
      'Mettez vos jeux de société en commun, votez pour ceux de la soirée et sachez qui apporte quoi. Les invités répondent sans créer de compte.',
  },
  {
    path: '/comment-ca-marche',
    title: `Organiser une soirée jeux de société, étape par étape | ${NAME}`,
    description:
      'Choisir la date, inviter par un lien, voter pour les jeux et répartir les boîtes à apporter : la soirée jeux de société en quatre étapes.',
  },
  {
    path: '/confidentialite',
    title: `Ce que ${NAME} garde sur toi | ${NAME}`,
    description: `Les données que ${NAME} conserve, qui les voit et pendant combien de temps. Aucun cookie de publicité ou de suivi.`,
  },
]

export const publicPage = (path: string) => PAGES.find((p) => p.path === path)

export const STEPS: readonly { title: string; text: string }[] = [
  {
    title: 'Choisis une date, ou plusieurs',
    text: 'Fixe le soir, ou propose jusqu’à huit dates. Chacun répond oui, peut-être ou non, et tu retiens la meilleure.',
  },
  {
    title: 'Envoie le lien',
    text: 'Partage-le sur WhatsApp ou ailleurs. Tes invités disent s’ils viennent, sans créer de compte.',
  },
  {
    title: 'Votez pour les jeux',
    text: 'Chaque jeu reçoit un « très envie », un « ça me va » ou un « pas ce soir ». L’avis des autres reste caché tant qu’on n’a pas voté.',
  },
  {
    title: 'Regarde qui apporte quoi',
    text: `${NAME} compose le programme et répartit les boîtes, en chargeant le moins de personnes possible.`,
  },
]

export const QUESTIONS: readonly { question: string; answer: string }[] = [
  {
    question: 'Faut-il un compte pour participer ?',
    answer:
      'Non. Un invité ouvre le lien, donne un prénom, répond, vote et peut proposer les jeux qu’il apporte. Le compte sert à organiser une soirée et à garder sa collection de jeux.',
  },
  {
    question: 'Comment les jeux de la soirée sont-ils choisis ?',
    answer: `${NAME} part des jeux de ceux qui viennent. Il garde ceux qui vont au nombre de joueurs et à la durée prévue, puis tient compte des votes et des envies. Un programme compte jusqu’à quatre jeux, et l’hôte peut en remplacer un.`,
  },
  {
    question: 'Et si quelqu’un annule ?',
    answer:
      'Le programme et la liste des jeux à apporter se recalculent avec les personnes qui restent. Une fois la première partie terminée, le programme ne bouge plus.',
  },
  {
    question: 'Faut-il installer une application ?',
    answer: `Non. ${NAME} s’ouvre dans le navigateur du téléphone ou de l’ordinateur. Tu peux aussi l’ajouter à ton écran d’accueil.`,
  },
  {
    question: 'Qui voit mon adresse et ma soirée ?',
    answer:
      'L’adresse n’est visible que par l’hôte et ceux qui viennent. La soirée s’ouvre avec un lien secret, et elle est tenue à l’écart des moteurs de recherche.',
  },
]
