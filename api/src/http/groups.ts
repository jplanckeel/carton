import { Hono } from 'hono'
import { z } from 'zod'
import * as groups from '../store/groups.ts'
import { checkLength, getUser, getVisitor, newSlug, readBody, type Services, tidy } from './context.ts'
import { bad } from './errors.ts'

export function groupRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  app.get('/groups', async (c) => c.json(await groups.userGroups(db, (await getUser(c, s)).id)))

  app.post('/groups', async (c) => {
    const user = await getUser(c, s)
    const name = tidy((await readBody(c, z.strictObject({ name: z.string() }))).name)
    if (!name) throw bad('Donne un nom au groupe.')
    checkLength(name, 50, 'Le nom')
    return c.json(await groups.createGroup(db, name, newSlug(), user.id), 201)
  })

  // Un groupe se montre par son lien. Sans en être membre, on ne voit que son
  // nom et le nombre de personnes.
  app.get('/groups/:slug', async (c) => {
    const { user } = await getVisitor(c, s)
    const group = await groups.groupBySlug(db, c.req.param('slug'))
    const member = group.members.some((m) => m.userId === user?.id)
    return c.json({ group: member ? group : { ...group, members: [] }, member, count: group.members.length })
  })

  app.post('/groups/:slug/join', async (c) => {
    const user = await getUser(c, s)
    const group = await groups.groupBySlug(db, c.req.param('slug'))
    await groups.joinGroup(db, group.id, user.id)
    return c.body(null, 204)
  })

  app.post('/groups/:slug/leave', async (c) => {
    const user = await getUser(c, s)
    const group = await groups.groupBySlug(db, c.req.param('slug'))
    await groups.leaveGroup(db, group.id, user.id)
    return c.body(null, 204)
  })

  return app
}
