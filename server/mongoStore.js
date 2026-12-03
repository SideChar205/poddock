// The same save database as saveStore.js, but in MongoDB (Atlas), for hosting where there's no writable disk (Vercel).
// One document per player and slot:
//   { _id: "alice:1", player: "alice", slot: 1, career: { ...the career as the game has it }, updatedAt: Date }
// It takes a collection, so tests can pass a fake one.
import { StoreError, SLOTS, checkName, checkSlot, checkCareer } from './saveStore.js'

export function createMongoStore(collection) {
  const idOf = (player, slot) => `${checkName(player)}:${checkSlot(slot)}`
  return {
    kind: 'mongodb',

    async players() {
      const names = await collection.distinct('player')
      return names.sort((a, b) => a.localeCompare(b))
    },

    async load(player, slot) {
      const doc = await collection.findOne({ _id: idOf(player, slot) })
      return doc?.career ?? null
    },

    async loadAll(player) {
      checkName(player)
      const docs = await collection.find({ player }).toArray()
      const out = {}
      for (const s of SLOTS) out[s] = docs.find((d) => d.slot === s)?.career ?? null
      return out
    },

    async save(player, slot, career) {
      const id = idOf(player, slot)
      checkCareer(slot, career)
      // the career is stored as sent; the _id is ours, so a career can't write somewhere else
      const { _id, ...clean } = career
      await collection.replaceOne(
        { _id: id },
        { _id: id, player, slot: Number(slot), career: clean, updatedAt: new Date() },
        { upsert: true },
      )
    },

    async remove(player, slot) {
      await collection.deleteOne({ _id: idOf(player, slot) })
    },
  }
}

// connects once and reuses the connection (serverless functions are reused between requests)
export async function connectMongo(uri = process.env.MONGODB_URI, dbName = process.env.MONGODB_DB || 'paddock') {
  if (!uri) throw new StoreError('MONGODB_URI is not set', 500)
  const cache = (globalThis.__paddockMongo ??= {})
  if (!cache.promise) {
    const { MongoClient } = await import('mongodb')
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 })
    cache.promise = client.connect().catch((e) => {
      cache.promise = null // try again next request
      throw e
    })
  }
  const client = await cache.promise
  const col = client.db(dbName).collection('saves')
  await (cache.index ??= col.createIndex({ player: 1 }).catch(() => {}))
  return col
}

export async function mongoStoreFromEnv() {
  return createMongoStore(await connectMongo())
}
