// Vercel serverless function: the save API (see server/saveStore.js for the routes), stored in MongoDB.
// Set MONGODB_URI (and optionally MONGODB_DB, default "paddock") in the Vercel project's environment variables.
import { apiMiddleware } from '../server/saveStore.js'
import { mongoStoreFromEnv } from '../server/mongoStore.js'

let handler
export default async function (req, res) {
  try {
    handler ??= apiMiddleware(await mongoStoreFromEnv())
  } catch (e) {
    console.error('save database unavailable:', e.message)
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: 'The save database is not available' }))
  }
  return handler(req, res, () => {
    res.statusCode = 404
    res.end()
  })
}
