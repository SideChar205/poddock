import fs from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import saveApi from './server/vitePlugin.js'

const PORT = 5179 // 5173 portfolio, 5174 hr-system, 5175 uno, 5176 landlord, 5177 snakes-ladders, 5178 wordsmith, 5179 this game
// the version shown on the title screen comes from package.json
const VERSION = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

export default defineConfig({
  plugins: [react(), saveApi()], // saveApi: the save database (JSON files in ./data), see server/saveStore.js
  server: { port: PORT, host: true, open: true, watch: { ignored: ['**/data/**'] } }, // saves are written to ./data: don't reload the page for them
  preview: { port: PORT, host: true },
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
})
