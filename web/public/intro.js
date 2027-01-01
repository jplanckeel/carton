// L'intro : les pions sortent du sac à l'ouverture de l'app. Le dessin est dans index.html, le mouvement
// dans src/intro.css. Ce fichier est à part, car le serveur interdit les scripts écrits dans la page.
;(() => {
  const html = document.documentElement
  // Un invité qui ouvre son lien veut répondre, pas attendre.
  if (/^\/[sg]\//.test(location.pathname)) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  try {
    // Une fois par ouverture : recharger la page ne la rejoue pas.
    if (sessionStorage.getItem('intro')) return
    sessionStorage.setItem('intro', '1')
  } catch {
    return
  }
  const events = ['pointerdown', 'keydown']
  const stop = () => {
    html.classList.remove('intro')
    for (const e of events) removeEventListener(e, stop)
  }
  html.classList.add('intro')
  // Un toucher ou une touche la passe.
  for (const e of events) addEventListener(e, stop)
  addEventListener('animationend', (e) => {
    if (e.target.id === 'intro') stop()
  })
})()
