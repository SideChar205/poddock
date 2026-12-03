// The MongoDB save store, against a small fake collection (no database needed), plus the Vercel function's body handling.
import http from 'node:http'
import * as C from '../src/game/career.js'
import { createMongoStore } from '../server/mongoStore.js'
import { apiMiddleware, MAX_BYTES } from '../server/saveStore.js'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
const throws = async (fn, status, m) => {
  try { await fn(); ok(false, m + ' (did not throw)') } catch (e) { ok(e.status === status, m + ' (status ' + e.status + ')') }
}

// just enough of a MongoDB collection
function fakeCollection() {
  const docs = new Map()
  const match = (d, q) => Object.entries(q).every(([k, v]) => d[k] === v)
  return {
    docs,
    async findOne(q) { const d = [...docs.values()].find((x) => match(x, q)); return d ? structuredClone(d) : null },
    find(q) { const r = [...docs.values()].filter((x) => match(x, q)).map((d) => structuredClone(d)); return { toArray: async () => r } },
    async distinct(f) { return [...new Set([...docs.values()].map((d) => d[f]))] },
    async replaceOne(q, doc, o) { if (docs.has(q._id) || o?.upsert) docs.set(q._id, structuredClone(doc)) },
    async deleteOne(q) { docs.delete(q._id) },
  }
}

const col = fakeCollection()
const store = createMongoStore(col)
const career = (slot) => C.newCareer({ teamName: 'Test Racing', color: '#e11d48', color2: '#fde047', length: 'medium', slot })

ok((await store.players()).length === 0, 'no players yet')
const empty = await store.loadAll('alice')
ok(empty[1] === null && empty[2] === null && empty[3] === null, 'empty slots are null')

const c1 = career(1)
await store.save('alice', 1, c1)
ok(JSON.stringify(await store.load('alice', 1)) === JSON.stringify(c1), 'a career round-trips unchanged')
ok(col.docs.get('alice:1').player === 'alice' && col.docs.get('alice:1').slot === 1, 'stored as one document per slot')
await store.save('alice', 1, { ...c1, round: 4 })
ok(col.docs.size === 1 && (await store.load('alice', 1)).round === 4, 'saving again replaces it')
await store.save('bob', 1, { ...career(1), team: { ...career(1).team, name: 'Bobs' } })
ok((await store.load('bob', 1)).team.name === 'Bobs' && (await store.load('alice', 1)).team.name === 'Test Racing', 'players do not mix')
ok((await store.players()).join() === 'alice,bob', 'players listed')
const all = await store.loadAll('alice')
ok(all[1].round === 4 && all[2] === null, 'loadAll')
await store.remove('alice', 1)
ok((await store.load('alice', 1)) === null, 'delete')
await store.remove('alice', 1)
ok(true, 'deleting nothing is fine')

await throws(() => store.save('../evil', 1, career(1)), 400, 'path in a name')
await throws(() => store.save('$where', 1, career(1)), 400, 'operator-looking name')
await throws(() => store.load('alice', 7), 400, 'bad slot')
await throws(() => store.save('alice', 1, { nope: true }), 400, 'not a career')
await throws(() => store.save('alice', 3, career(1)), 400, 'career for another slot')
await throws(() => store.save('alice', 1, { ...career(1), junk: 'x'.repeat(MAX_BYTES) }), 413, 'too big')
await store.save('carol', 2, { ...career(2), _id: 'bob:1' })
ok(col.docs.get('bob:1').player === 'bob' && col.docs.has('carol:2'), 'a career cannot choose its own _id')

// over HTTP, including the way Vercel hands over a body that is already parsed (req.body)
const mw = apiMiddleware(store)
const server = http.createServer((req, res) => {
  if (req.headers['x-vercel'] && req.method === 'PUT') {
    let t = ''
    req.on('data', (c) => (t += c)).on('end', () => { req.body = JSON.parse(t); mw(req, res, () => res.end('next')) })
  } else mw(req, res, () => { res.statusCode = 404; res.end('next') })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`
const c3 = career(3)
const r1 = await fetch(base + '/api/saves/dave/3', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c3) })
ok(r1.status === 204, 'PUT over HTTP')
const r2 = await fetch(base + '/api/saves/dave/3', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-vercel': '1' }, body: JSON.stringify(c3) })
ok(r2.status === 204, 'PUT with a pre-parsed req.body (Vercel)')
ok(JSON.stringify((await (await fetch(base + '/api/saves/dave/3')).json()).career) === JSON.stringify(c3), 'GET over HTTP')
await new Promise((r) => server.close(r))

console.log(pass, 'passed', fail, 'failed')
if (fail) process.exit(1)
