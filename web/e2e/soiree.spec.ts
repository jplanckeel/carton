import { type Browser, devices, expect, type Page, test } from '@playwright/test'

// Une soirée entière, du compte de l'hôte au gagnant de la dernière partie.

async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  return context.newPage()
}

async function signUp(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}@example.fr`
  await page.goto('/')
  await page.getByRole('link', { name: 'Commencer' }).click()
  await page.getByLabel('Adresse email').fill(email)
  await page.getByRole('button', { name: 'Recevoir mon code' }).click()
  const code = await page.getByText('Mode développement').locator('strong').innerText()
  await page.getByLabel('Code à six chiffres').fill(code)
  await expect(page.getByRole('heading', { name: 'Choisis ton pion' })).toBeVisible()
  await page.getByLabel('Ton prénom').fill(name)
  await page.getByRole('button', { name: 'C’est moi' }).click()
}

async function addGame(page: Page, name: string, minutes: string) {
  await page.goto('/jeux/ajouter')
  await page.getByRole('button', { name: 'Remplir une fiche' }).click()
  await page.getByLabel('Nom du jeu').fill(name)
  await page.getByRole('button', { name: minutes, exact: true }).click()
  await page.getByRole('button', { name: 'Ajouter à ma collection' }).click()
  await expect(page.getByText(`${name} est dans ta collection`)).toBeVisible()
}

test('une soirée du début à la fin', async ({ browser }) => {
  const host = await phone(browser)
  const lea = await phone(browser)
  const tom = await phone(browser)

  await signUp(host, 'Jeremy')
  await expect(host.getByRole('heading', { name: 'Mes soirées' })).toBeVisible()
  await addGame(host, 'Kraken Bistro', '30 min')
  await signUp(lea, 'Lea')
  await addGame(lea, 'Grand Virage', '45 min')
  await addGame(lea, 'Songes', '30 min')

  // Elle filtre ses jeux, regarde une fiche et retrouve ses filtres au retour.
  await lea.goto('/jeux')
  await lea.getByRole('button', { name: 'Filtrer' }).click()
  await lea.getByRole('group', { name: 'Durée maximum' }).getByRole('button', { name: '30 min' }).click()
  await lea.getByRole('button', { name: 'Voir 1 jeu' }).click()
  await expect(lea.getByRole('link', { name: /Grand Virage/ })).toHaveCount(0)
  await lea.getByRole('link', { name: /Songes/ }).click()
  await expect(lea.getByRole('heading', { name: 'Songes' })).toBeVisible()
  await lea.goBack()
  await lea.getByRole('button', { name: 'Retirer le critère 30 min max' }).click()
  await expect(lea.getByRole('link', { name: /Grand Virage/ })).toBeVisible()

  // L'hôte crée la soirée et récupère le message pour WhatsApp.
  await host.goto('/soirees/nouvelle')
  await host.getByLabel('Adresse').fill('12 rue des Lilas, Lyon')
  await host.getByRole('button', { name: 'Un joueur de moins' }).click()
  await host.getByRole('button', { name: 'Un joueur de moins' }).click()
  await host.getByRole('button', { name: 'Créer et inviter' }).click()
  const whatsapp = await host.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href')
  const message = new URL(whatsapp ?? '').searchParams.get('text') ?? ''
  expect(message).toContain('chez Jeremy')
  const link = message.split('\n').at(-1) ?? ''
  expect(link).toContain('/s/')
  await host.getByRole('button', { name: 'Fermer' }).click()

  // Léa a un compte : elle vient et apporte ses jeux.
  await lea.goto(link)
  await expect(lea.getByText('Jeremy t’invite à jouer')).toBeVisible()
  await expect(lea.getByText('rue des Lilas')).toHaveCount(0)
  await lea.getByRole('button', { name: 'Je viens' }).click()
  await lea.getByRole('button', { name: 'Je viens', exact: true }).click()
  await expect(lea.getByText('12 rue des Lilas')).toBeVisible()

  // L'agenda : Google, puis le fichier du téléphone.
  await lea.getByRole('button', { name: 'Ajouter à mon agenda' }).click()
  const google = new URL((await lea.getByRole('link', { name: 'Google Agenda' }).getAttribute('href')) ?? '')
  expect(google.searchParams.get('location')).toBe('12 rue des Lilas, Lyon')
  const file = await lea.getByRole('link', { name: /Agenda du téléphone|Agenda Apple/ }).getAttribute('href')
  const ics = await lea.request.get(file ?? '')
  expect(ics.headers()['content-type']).toContain('text/calendar')
  expect(await ics.text()).toContain('BEGIN:VEVENT')
  await lea.getByRole('button', { name: 'Fermer' }).click()

  // Elle vote : trois jeux, trois façons de voter.
  await lea.getByRole('button', { name: 'Choisir mes jeux' }).click()
  await expect(lea.getByText('1 sur 3')).toBeVisible()
  for (let i = 1; i <= 3; i++) {
    await expect(lea.getByText(`${i} sur 3`)).toBeVisible()
    await lea.getByRole('button', { name: 'Très envie' }).click()
  }
  await expect(lea.getByRole('heading', { name: 'C’est noté' })).toBeVisible()

  // Tom n'a pas de compte et glisse une boîte à gauche.
  await tom.goto(link)
  await tom.getByRole('button', { name: 'Je viens' }).click()
  await tom.getByLabel('Ton prénom').fill('Tom')
  await tom.getByRole('button', { name: 'Rigoler' }).click()
  await tom.getByRole('button', { name: 'Je viens', exact: true }).click()
  await tom.getByRole('button', { name: 'Choisir mes jeux' }).click()
  await expect(tom.getByText('1 sur 3')).toBeVisible()
  const refused = await tom.getByRole('heading', { level: 1 }).innerText()
  const box = await tom
    .getByAltText(/Boîte du jeu/)
    .or(tom.getByLabel(/Boîte du jeu/))
    .first()
    .boundingBox()
  if (!box) throw new Error('boîte introuvable')
  await tom.mouse.move(box.x + 120, box.y + 120)
  await tom.mouse.down()
  await tom.mouse.move(box.x - 40, box.y + 124, { steps: 8 })
  await expect(tom.locator('span[aria-hidden]', { hasText: 'Pas ce soir' })).toBeVisible()
  await tom.mouse.up()
  await expect(tom.getByText('2 sur 3')).toBeVisible()
  await tom.getByRole('button', { name: 'Très envie' }).click()
  await expect(tom.getByText('3 sur 3')).toBeVisible()
  await tom.getByRole('button', { name: 'Très envie' }).click()
  await expect(tom.getByText(/fait envie à 2 d’entre vous/)).toBeVisible()
  await expect(tom.getByRole('button', { name: `${refused} : Pas ce soir. Changer mon vote` })).toBeVisible()

  // Tom ferme et rouvre le lien : on le reconnaît.
  await tom.goto(link)
  await expect(tom.getByText('Tom (toi)')).toBeVisible()

  // Les sacs, et la liste pour WhatsApp.
  await host.goto(`${link}/sacs`)
  await expect(host.getByText('Un seul sac suffit')).toBeVisible()
  await expect(host.getByText('Déjà chez toi :')).toBeVisible()
  await host.getByRole('button', { name: 'Envoyer la liste' }).click()
  const list = new URL(
    (await host.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href')) ?? '',
  ).searchParams.get('text')
  expect(list).toMatch(/• Lea : (Grand Virage et Songes|Songes et Grand Virage)/)
  await host.getByRole('button', { name: 'Fermer' }).click()

  // Léa annule : tout se recalcule.
  await host.getByRole('button', { name: /^Lea vient/ }).click()
  await expect(host.getByText(/Sans Lea, on se passe de/)).toBeVisible()
  await host.getByRole('button', { name: /^Lea ne vient pas/ }).click()
  await expect(host.getByText(/Avec Lea/)).toBeVisible()

  // Les fiches de score : une par jeu, avec le nom de ceux qui viennent.
  await host.goto(`${link}/programme`)
  await host.getByRole('link', { name: 'Imprimer les fiches de score' }).click()
  const sheets = host.getByRole('article')
  await expect(sheets).toHaveCount(3)
  await expect(sheets.first().getByRole('columnheader', { name: 'Tom' })).toBeVisible()
  await host.getByRole('button', { name: 'Tom' }).click()
  await host.getByRole('button', { name: 'Songes' }).click()
  await expect(sheets).toHaveCount(2)
  await expect(sheets.first().getByRole('columnheader', { name: 'Tom' })).toHaveCount(0)
  // L'hôte écrit les lignes de son jeu, pas celles des jeux de Léa.
  await expect(host.getByRole('button', { name: 'Écrire les lignes de ce jeu' })).toHaveCount(1)
  await host.getByRole('button', { name: 'Écrire les lignes de ce jeu' }).click()
  await host.getByLabel('Une ligne par score').fill('Plats\nPourboires (1 pour 3)')
  await host.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(host.getByRole('rowheader', { name: /Pourboires.*1 pour 3/ })).toBeVisible()
  await host.evaluate(() => {
    window.print = () => document.body.setAttribute('data-printed', document.title)
  })
  await host.getByRole('button', { name: 'Imprimer' }).click()
  await expect(host.locator('body')).toHaveAttribute('data-printed', /^Fiches de score, /)

  // Le soir même : l'hôte avance la date pour le test.
  const now = Date.now()
  const slug = link.split('/s/')[1]
  const moved = await host.request.patch(`/api/events/${slug}`, {
    data: { startsAt: new Date(now - 60_000).toISOString(), endsAt: new Date(now + 3 * 3600_000).toISOString() },
  })
  expect(moved.ok()).toBe(true)
  await host.goto(link)
  const count = Number((await host.getByText(/Partie 1 sur/).innerText()).split(' ').at(-1))

  // On note les points, chacun sur son téléphone, et les totaux suivent.
  await host.getByRole('link', { name: 'Noter les scores' }).click()
  await host
    .getByRole('button', { name: /^Jeremy, .*: vide$/ })
    .first()
    .click()
  const pad = host.getByRole('region', { name: 'Pavé de chiffres' })
  for (const key of ['1', '2', 'Changer le signe', 'Suivant'])
    await pad.getByRole('button', { name: key, exact: true }).click()
  await host.keyboard.type('47')
  await host.keyboard.press('Escape')
  await expect(host.getByLabel('Total de Jeremy, −12 points')).toBeVisible()
  await tom.goto(host.url())
  await expect(tom.getByLabel('Total de Jeremy, −12 points')).toBeVisible()
  await tom.getByRole('button', { name: /^Jeremy, .*: −12$/ }).click()
  await tom.getByRole('button', { name: 'Effacer' }).click()
  await tom.getByRole('button', { name: 'Fermer' }).click()
  await expect(tom.getByLabel(/^Total de Jeremy/)).toHaveCount(0)
  await host.getByRole('button', { name: 'Partie terminée' }).click()
  await expect(host.getByText('Qui a gagné ?')).toBeVisible()
  await expect(host.getByRole('button', { name: 'Lea 47' })).toBeVisible()
  await host.goto(link)

  for (let i = 0; i < count; i++) {
    await host.getByRole('button', { name: 'Partie terminée' }).click()
    await host.getByRole('button', { name: 'Tom', exact: true }).click()
  }
  await expect(host.getByRole('heading', { name: 'Merci, et à bientôt' })).toBeVisible()
  await expect(host.getByText('Tom mène')).toBeVisible()
})

test('plusieurs dates : les invités votent, l’hôte choisit', async ({ browser }) => {
  const host = await phone(browser)
  const tom = await phone(browser)
  await signUp(host, 'Jeremy')
  await expect(host.getByRole('heading', { name: 'Mes soirées' })).toBeVisible()
  await addGame(host, 'Kraken Bistro', '30 min')

  // Trois dates proposées, l'adresse reste cachée.
  await host.goto('/soirees/nouvelle')
  await host.getByLabel('Adresse').fill('12 rue des Lilas, Lyon')
  await host.getByRole('button', { name: 'Proposer une autre date' }).click()
  await host.getByRole('button', { name: 'Proposer une autre date' }).click()
  await host.getByRole('button', { name: 'Créer et inviter' }).click()
  const whatsapp = await host.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href')
  const message = new URL(whatsapp ?? '').searchParams.get('text') ?? ''
  expect(message.match(/^• /gm)).toHaveLength(3)
  const link = message.split('\n').at(-1) ?? ''
  await host.getByRole('button', { name: 'Fermer' }).click()

  // Tom répond sans compte : non au vendredi, oui au samedi, peut-être au dimanche.
  await tom.goto(link)
  await tom.getByRole('button', { name: 'Donner mes dates' }).click()
  await tom.getByLabel('Ton prénom').fill('Tom')
  await tom
    .getByRole('group', { name: /^vendredi/ })
    .getByRole('button', { name: 'Non' })
    .click()
  await tom.getByRole('button', { name: 'Envoyer mes dates' }).click()
  await expect(tom.getByText('Réponds pour chaque date proposée.')).toBeVisible()
  await tom
    .getByRole('group', { name: /^samedi/ })
    .getByRole('button', { name: 'Oui' })
    .click()
  await tom
    .getByRole('group', { name: /^dimanche/ })
    .getByRole('button', { name: 'Peut-être' })
    .click()
  await tom.getByRole('button', { name: 'Envoyer mes dates' }).click()
  await expect(tom.getByText('C’est noté, Tom')).toBeVisible()
  await expect(tom.getByText('rue des Lilas')).toHaveCount(0)

  // L'hôte voit la favorite et la retient.
  await host.goto(link)
  await expect(host.getByRole('button', { name: /^Samedi.*La favorite.*2 oui/ })).toBeVisible()
  await host.getByRole('button', { name: /^Retenir samedi/ }).click()
  await expect(host.getByRole('dialog', { name: 'Annoncer la date' })).toContainText('C’est décidé')
  await host.getByRole('button', { name: 'Fermer' }).click()
  await expect(host.getByRole('heading', { name: /^Samedi/ })).toBeVisible()

  await tom.goto(link)
  await expect(tom.getByRole('heading', { name: /^Samedi/ })).toBeVisible()
  await expect(tom.getByText('12 rue des Lilas')).toBeVisible()
})

test('un invité sans compte apporte un jeu', async ({ browser }) => {
  const host = await phone(browser)
  const tom = await phone(browser)
  await signUp(host, 'Nora')
  await host.goto('/soirees/nouvelle')
  await host.getByRole('button', { name: 'Créer et inviter' }).click()
  const whatsapp = await host.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href')
  const link = new URL(whatsapp ?? '').searchParams.get('text')?.split('\n').at(-1) ?? ''

  await tom.goto(link)
  await tom.getByRole('button', { name: 'Je viens' }).click()
  await tom.getByLabel('Ton prénom').fill('Tom')
  await tom.getByRole('button', { name: 'Je viens', exact: true }).click()
  await tom.getByRole('button', { name: 'Voir la soirée' }).click()
  await tom.getByRole('link', { name: 'J’apporte aussi' }).click()
  await tom.getByLabel('Chercher un jeu par son nom').fill('Skyjo')
  await tom.getByRole('button', { name: 'Créer la fiche de « Skyjo »' }).click()
  await tom.getByRole('button', { name: 'Proposer ce jeu' }).click()
  await expect(tom.getByText('Skyjo est proposé')).toBeVisible()
  await expect(tom.getByRole('button', { name: 'Ne plus proposer Skyjo' })).toBeVisible()
  await tom.getByRole('link', { name: 'Voir la soirée' }).click()
  await expect(tom.getByText('Tu proposes Skyjo')).toBeVisible()

  await host.goto(`${link}/sacs`)
  await expect(host.getByText('Un seul sac suffit')).toBeVisible()
  await expect(host.getByAltText('Skyjo').or(host.getByLabel('Skyjo')).first()).toBeVisible()

  // Il change d'avis : le jeu quitte la soirée.
  await tom.getByRole('link', { name: 'J’apporte aussi' }).click()
  await tom.getByRole('button', { name: 'Ne plus proposer Skyjo' }).click()
  await expect(tom.getByText('Propose tes jeux')).toBeVisible()
})

test('sans JavaScript, les pages publiques se lisent quand même', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('qui ramène quoi')
  await page.getByRole('link', { name: 'Voir comment ça marche' }).click()
  await expect(page.getByRole('heading', { name: 'Questions fréquentes' })).toBeVisible()
  await expect(page).toHaveTitle(/^Organiser une soirée jeux de société/)
  await page.goto('/confidentialite')
  await expect(page.getByText('Les cookies')).toBeVisible()
})

test('un lien inconnu et une page inconnue', async ({ page }) => {
  await page.goto('/s/nimportequoi')
  await expect(page.getByText('Cette soirée n’existe pas ou plus.')).toBeVisible()
  await page.goto('/perdu')
  await expect(page.getByText('Cette page n’existe pas.')).toBeVisible()
})

test('l’app s’ouvre sans réseau une fois installée', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'allow' })
  const page = await context.newPage()
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await page.reload()
  await context.setOffline(true)
  await page.goto('/jeux')
  await expect(page.getByText(/Pas de réseau/)).toBeVisible({ timeout: 15_000 })
  await context.close()
})

test('installer l’app : un bouton sur Android, la marche à suivre sur iPad', async ({ browser }) => {
  const android = await phone(browser)
  await signUp(android, 'Nora')
  await android.getByRole('link', { name: 'Installe l’app' }).click()
  await expect(android.getByRole('heading', { name: 'Sur Android' })).toBeVisible()
  // Chrome n'envoie sa proposition qu'après un moment : on la joue à sa place.
  await android.evaluate(() => {
    const offer = Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => window.dispatchEvent(new Event('appinstalled')),
    })
    window.dispatchEvent(offer)
  })
  await android.getByRole('button', { name: 'Installer' }).click()
  await expect(android.getByText('l’app est installée ici')).toBeVisible()
  await android.getByRole('link', { name: 'Retour à l’accueil' }).click()
  await expect(android.getByRole('heading', { name: 'Mes soirées' })).toBeVisible()
  await expect(android.getByRole('link', { name: 'Installe l’app' })).toHaveCount(0)

  const { defaultBrowserType: _, ...ipad } = devices['iPad Pro 11 landscape']
  const tablet = await (await browser.newContext(ipad)).newPage()
  await signUp(tablet, 'Tom')
  await tablet.getByRole('link', { name: 'Installe l’app' }).click()
  await expect(tablet.getByRole('heading', { name: 'Sur iPhone et iPad' })).toBeVisible()
  await expect(tablet.getByText('Sur l’écran d’accueil', { exact: true })).toBeVisible()

  // Fermé une fois, le rappel ne revient pas.
  await tablet.goto('/')
  await tablet.getByRole('button', { name: 'Ne plus proposer l’installation' }).click()
  await tablet.reload()
  await expect(tablet.getByRole('heading', { name: 'Mes soirées' })).toBeVisible()
  await expect(tablet.getByRole('link', { name: 'Installe l’app' })).toHaveCount(0)
})
