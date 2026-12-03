// Puts the save API (see saveStore.js) on the Vite dev server and on `vite preview`, so `npm run dev` is all you run.
// Saves go to JSON files in ./data, or to MongoDB if MONGODB_URI is set (the same database the Vercel deploy uses).
import path from 'node:path'
import { createStore, apiMiddleware } from './saveStore.js'
import { mongoStoreFromEnv } from './mongoStore.js'

export default function saveApi({ dataDir = process.env.PADDOCK_DATA || path.resolve('data') } = {}) {
  const useMongo = Boolean(process.env.MONGODB_URI)
  const mount = (server) => {
    let mw
    if (useMongo) {
      let ready
      mw = async (req, res, next) => {
        ready ??= mongoStoreFromEnv().then(apiMiddleware)
        try {
          return (await ready)(req, res, next)
        } catch (e) {
          ready = null
          res.statusCode = 503
          res.end('The save database is not available')
        }
      }
    } else {
      mw = apiMiddleware(createStore(dataDir))
    }
    server.middlewares.use(mw)
    server.config.logger.info(`  saves: ${useMongo ? 'MongoDB' : path.join(dataDir, 'players')}`, { timestamp: false })
  }
  return { name: 'paddock-save-api', configureServer: mount, configurePreviewServer: mount }
}
