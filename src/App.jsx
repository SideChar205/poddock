import { useEffect, useState } from 'react'
import Title from './screens/Title.jsx'
import NewCareer from './screens/NewCareer.jsx'
import HQ from './screens/HQ.jsx'
import Weekend from './screens/Weekend.jsx'
import TestLab from './screens/TestLab.jsx'
import TestDay from './screens/TestDay.jsx'
import * as C from './game/career.js'
import { saveSlot } from './game/save.js'
import RaceView from './components/RaceView.jsx'
import Showroom from './components/Showroom.jsx'
import { createRace, qualifying } from './game/race.js'
import { SERIES } from './game/series.js'
import { trackById, SEASON_TRACKS, raceLaps } from './game/tracks.js'

// a quick test race straight from the address bar: ?testrace=<track id>&series=wgp (for checking the 3D view; &sc=1 for the safety car)
function TestRace() {
  const [t] = useState(() => {
    const q = new URLSearchParams(location.search)
    let c = C.newCareer({ teamName: 'Test Racing', color: '#e11d48', color2: '#fde047', length: 'long', slot: 0 })
    c = { ...c, series: q.get('series') ?? 'wgp' }
    const track = trackById(q.get('testrace')) ?? SEASON_TRACKS[0]
    const series = SERIES[c.series]
    const pre = C.strategyPresets(raceLaps(series, track))
    let ent = C.entrants(c, [pre[0], pre[1]])
    const qq = qualifying({ series, track, entrants: ent, seed: 3 })
    const by = Object.fromEntries(ent.map((e) => [e.id, e]))
    ent = qq.map((x) => by[x.id])
    const race = createRace({ series, track, entrants: ent, seed: 5 })
    if (q.get('at')) for (const c of race.cars) { c.progress += Number(q.get('at')); c.lap = Math.max(c.lap, 0) } // &at=0.4: start 40% of the way round the lap (for checking a corner or a bridge)
    if (q.get('sc')) race.sc = { untilLap: 99 } // &sc=1: start with the safety car out (for checking how it looks)
    return { race, track }
  })
  return <RaceView race={t.race} trackDef={t.track} onFinish={() => {}} />
}

// screens: title -> new career -> HQ <-> race weekend
export default function App() {
  const q = new URLSearchParams(location.search)
  if (q.has('testrace')) return <TestRace />
  if (q.has('showroom')) return <Showroom color="#e11d48" color2="#fde047" number={16} height={window.innerHeight} zoom={Number(q.get('showroom')) || 1.6} spin={false} angle={Number(q.get('angle') ?? -0.6)} />
  return <Game />
}

function Game() {
  const [screen, setScreen] = useState('title')
  const [newSlot, setNewSlot] = useState(1)
  const [career, setCareer] = useState(null)
  // the test lab's throwaway career (kept apart from `career`, so it is never autosaved)
  const [testCareer, setTestCareer] = useState(null)
  const [testOpts, setTestOpts] = useState(null)
  const [testDayTrack, setTestDayTrack] = useState(null) // a private test day booked from HQ

  // autosave whenever the career changes
  useEffect(() => {
    if (career) saveSlot(career)
  }, [career])

  if (screen === 'lab') {
    return (
      <TestLab
        last={testOpts}
        onBack={() => setScreen('title')}
        onStart={(opts, c) => {
          setTestOpts(opts)
          setTestCareer(c)
          setScreen('labWeekend')
        }}
      />
    )
  }
  if (screen === 'labWeekend' && testCareer) {
    return (
      <Weekend
        key={testCareer.created}
        career={testCareer}
        setCareer={setTestCareer}
        test={{ laps: testOpts.laps || 0, grid: testOpts.grid, start: testOpts.start }}
        onDone={() => setScreen('lab')}
      />
    )
  }
  if (screen === 'new') {
    return (
      <NewCareer
        slot={newSlot}
        onBack={() => setScreen('title')}
        onStart={(opts) => {
          setCareer(C.newCareer(opts))
          setScreen('hq')
        }}
      />
    )
  }
  if (screen === 'hq' && career) {
    return (
      <HQ
        career={career}
        setCareer={setCareer}
        onRace={() => setScreen('weekend')}
        onQuit={() => setScreen('title')}
        onTestDay={(trackId) => {
          setTestDayTrack(trackId)
          setScreen('testDay')
        }}
      />
    )
  }
  if (screen === 'testDay' && career && testDayTrack) {
    return (
      <TestDay
        career={career}
        setCareer={setCareer}
        trackId={testDayTrack}
        onDone={(c) => {
          setCareer(c)
          setScreen('hq')
        }}
      />
    )
  }
  if (screen === 'weekend' && career) {
    return (
      <Weekend
        career={career}
        setCareer={setCareer}
        onDone={(c) => {
          setCareer(c)
          setScreen('hq')
        }}
      />
    )
  }
  return (
    <Title
      onContinue={(c) => {
        setCareer(C.migrateCareer(c))
        setScreen('hq')
      }}
      onNew={(slot) => {
        setNewSlot(slot)
        setScreen('new')
      }}
      onLab={() => setScreen('lab')}
    />
  )
}
