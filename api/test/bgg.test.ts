import { createServer, type RequestListener } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, onTestFinished, test } from 'vitest'
import { Bgg, BggBusyError, BggDisabledError } from '../src/bgg.ts'

const THING = `<?xml version="1.0" encoding="utf-8"?>
<items><item type="boardgame" id="42">
<image>https://cf.geekdo-images.com/x.jpg</image>
<name type="alternate" sortindex="1" value="Lighthouse"/>
<name type="primary" sortindex="1" value="Le Phare &amp; la Mer"/>
<description>Un fant&amp;ocirc;me muet guide le groupe.&amp;#10;Il ne parle jamais. Jamais.</description>
<minplayers value="2"/><maxplayers value="7"/><playingtime value="45"/><minage value="10"/>
<poll name="suggested_numplayers" totalvotes="10">
<results numplayers="4"><result value="Best" numvotes="8"/><result value="Recommended" numvotes="2"/><result value="Not Recommended" numvotes="0"/></results>
<results numplayers="7"><result value="Best" numvotes="1"/><result value="Recommended" numvotes="5"/><result value="Not Recommended" numvotes="4"/></results>
<results numplayers="7+"><result value="Best" numvotes="9"/></results>
</poll>
<link type="boardgamecategory" id="1" value="Party Game"/>
<link type="boardgamemechanic" id="3" value="Dice Rolling"/>
<link type="boardgamecategory" id="4" value="Deduction"/>
<link type="boardgamefamily" id="5" value="Memory"/>
<link type="boardgamemechanic" id="2" value="Cooperative Game"/>
<statistics page="1"><ratings><usersrated value="1234"/><average value="7.53"/><averageweight value="2.1"/></ratings></statistics>
</item></items>`

const SEARCH = `<?xml version="1.0" encoding="utf-8"?>
<items total="3">
<item type="boardgame" id="1"><name type="primary" value="Le Grand Phare"/><yearpublished value="2020"/></item>
<item type="boardgame" id="2"><name type="primary" value="Phare"/><yearpublished value="1999"/></item>
<item type="boardgame" id="3"><name type="primary" value="Phare Ouest"/></item>
</items>`

async function fakeBgg(listener: RequestListener): Promise<string> {
  const server = createServer(listener)
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  onTestFinished(() => void server.close())
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

test('lit une fiche, une seule fois', async () => {
  let calls = 0
  const url = await fakeBgg((req, res) => {
    calls++
    res.writeHead(req.headers.authorization === 'Bearer jeton' ? 200 : 401).end(THING)
  })
  const bgg = new Bgg('jeton', url)
  expect(await bgg.game(42)).toEqual({
    bggId: 42,
    name: 'Le Phare & la Mer',
    pitch: '',
    kind: 'cooperatif',
    weight: 'moyen',
    minPlayers: 2,
    maxPlayers: 7,
    bestPlayers: [4],
    duration: 45,
    learn: 15,
    minAge: 10,
    steps: [],
    contents: [],
    tags: ['enquete', 'des'],
    rating: { average: 7.53, voters: 1234 },
    imageUrl: 'https://cf.geekdo-images.com/x.jpg',
  })
  await bgg.game(42)
  expect(calls).toBe(1)
})

test('lit plusieurs fiches en une demande', async () => {
  const paths: string[] = []
  const url = await fakeBgg((req, res) => {
    paths.push(req.url ?? '')
    res.end(THING)
  })
  const found = await new Bgg('jeton', url).games([42, 43])
  expect(found.map((g) => g.bggId)).toEqual([42])
  expect(paths).toEqual(['/xmlapi2/thing?id=42,43&stats=1'])
})

test('met les noms les plus proches d’abord', async () => {
  const bgg = new Bgg('jeton', await fakeBgg((_, res) => res.end(SEARCH)))
  expect(await bgg.search('phare')).toEqual([
    { bggId: 2, name: 'Phare', year: 1999 },
    { bggId: 3, name: 'Phare Ouest', year: 0 },
    { bggId: 1, name: 'Le Grand Phare', year: 2020 },
  ])
})

test('une recherche sans résultat est vide', async () => {
  const bgg = new Bgg('jeton', await fakeBgg((_, res) => res.end('<items total="0"></items>')))
  expect(await bgg.search('zzz')).toEqual([])
})

test('explique pourquoi la recherche est impossible', async () => {
  await expect(new Bgg('').search('x')).rejects.toThrow(BggDisabledError)
  const busy = new Bgg('jeton', await fakeBgg((_, res) => res.writeHead(202).end()))
  await expect(busy.search('x')).rejects.toThrow(BggBusyError)
})
