import * as C from '../src/game/career.js'
import { createRace, stepRace, command, baseLapTime } from '../src/game/race.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS } from '../src/game/tracks.js'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
for (let r = 0; r < 12; r++) {
  let c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: ['short', 'medium', 'long'][r % 3], slot: 1 })
  const series = SERIES[c.series]
  const track = SEASON_TRACKS[r % SEASON_TRACKS.length]
  const pre = C.strategyPresets(series.laps)
  const ent = C.entrants(c, [pre[0], pre[1]])
  const race = createRace({ series, track, entrants: ent, seed: r, practice: Math.round(baseLapTime(series, track) * 7) })
  const [a, b] = race.cars.filter((x) => x.isPlayer)
  command(race, a.id, { program: 'quali' })
  command(race, b.id, { program: 'long' })
  let g = 0
  while (!race.done && g++ < 5000) stepRace(race, 1)
  ok(race.done, 'session ends')
  ok(race.cars.every((x) => !x.dnf && !x.finished), 'nobody retires in practice')
  ok(race.cars.every((x) => (x.laps ?? 0) >= 3), 'everyone does laps: ' + race.cars.map((x) => x.laps).join(','))
  ok(a.data.quali > 0, 'quali programme gathers data ' + JSON.stringify(a.data))
  ok(b.data.tyres > 0, 'long run gathers data ' + JSON.stringify(b.data))
  const prep = C.prepFromPractice(a.data)
  ok(prep.qualiPace >= C.BASE_PREP.qualiPace && prep.pace >= C.BASE_PREP.pace, 'practice never hurts')
}
console.log(pass, 'passed', fail, 'failed')
