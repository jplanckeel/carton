// Le nom et les textes publics sont définis une seule fois, par l'API.
export * from '../../../api/src/site'

/** Vrai si le serveur a envoyé une page déjà remplie, donc à une personne sans cookie. */
export const firstVisit = typeof document !== 'undefined' && !!document.getElementById('root')?.hasChildNodes()
