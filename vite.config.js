import fs from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const PORT = 5179 // 5173 portfolio, 5174 hr-system, 5175 uno, 5176 landlord, 5177 snakes-ladders, 5178 wordsmith, 5179 this game
// the version shown on the title screen comes from package.json
const VERSION = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

export default defineConfig({
  plugins: [react()],
  server: { port: PORT, host: true, open: true },
  preview: { port: PORT, host: true },
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
})
