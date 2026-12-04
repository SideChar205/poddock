import { useMemo, useState } from 'react'
import * as C from '../game/career.js'
import { SERIES } from '../game/series.js'
import { trackById } from '../game/tracks.js'
import { createRace, fmtLap, baseLapTime } from '../game/race.js'
import { setupScore } from '../game/setup.js'
import RaceView from '../components/RaceView.jsx'
import SetupPanel from '../components/SetupPanel.jsx'
import Helmet from '../components/Helmet.jsx'
import Traits from '../components/Traits.jsx'
import Lineup from '../components/Lineup.jsx'
import { TrackCard } from './HQ.jsx'

const money = C.fmtMoney
const SESSION_LAPS = 9 // how long the day is, in laps of the circuit

// A private test day: plan (set-ups, prototype parts) -> on track (only your cars, in 3D) -> the report
export default function TestDay({ career: c, setCareer, trackId, onDone }) {
  const track = useMemo(() => trackById(trackId), [trackId])
  const series = SERIES[c.series]
  // any two of your three drivers can test (the reserve too)
  const [lineup, setLineup] = useState(() => C.raceLineup(c))
  const mine = lineup.map((id) => c.drivers[id])
  const [step, setStep] = useState('plan')
  const [setups, setSetups] = useState(() => {
    const s = C.startingSetup(c, track)
    return [{ ...s }, { ...s, wing: Math.min(100, s.wing + 10) }] // two ideas to compare, to start with
  })
  const [proto, setProto] = useState(c.team.rnd.some((p) => !p.sure))
  const [race, setRace] = useState(null)
  const [report, setReport] = useState(null)
  const base = C.trackKnowledge(c, track.id)

  const start = () => {
    const booked = C.bookTestDay(c, track.id)
    if (booked === c) return
    setCareer(booked) // paid for (and saved) now
    const presets = C.strategyPresets(series.laps)
    const ent = C.entrants(booked, [presets[0], presets[0]], {}, setups, lineup)
      .filter((e) => e.isPlayer)
      .map((e) => ({ ...e, car: proto ? C.protoCar(booked) : C.playerCar(booked), proto, strategy: { ...e.strategy, start: 'medium', stops: [] } }))
    setRace(createRace({ series, track, entrants: ent, seed: Math.floor(Math.random() * 1e9), practice: Math.round(baseLapTime(series, track) * SESSION_LAPS) }))
    setStep('live')
  }
  const finish = (r) => {
    const cars = r.cars
    const laps = cars.reduce((a, x) => a + (x.laps ?? 0), 0)
    const learned = C.testDayLearned(cars)
    const best = C.bestTriedSetup(cars, track)
    setReport({ cars: cars.map((x) => ({ id: x.id, driver: x.driver, laps: x.laps ?? 0, best: x.bestLap, log: x.log, data: { ...x.data } })), laps, learned, best, before: base })
    setStep('report')
  }
  const done = () => {
    onDone(C.finishTestDay(c, { trackId: track.id, laps: report.laps, best: report.best, proto, learned: report.learned }))
  }

  if (step === 'live')
    return (
      <RaceView
        key="test"
        race={race}
        trackDef={track}
        onFinish={finish}
        testDay
        knowledgeOf={() => Math.min(100, base + C.testDayLearned(race.cars))}
      />
    )

  return (
    <div className="weekend" style={{ '--c': c.team.color, '--s': series.color }}>
      <header className="wk-head">
        <div>
          <div className="muted small">Private test day · {series.name}</div>
          <h1>{track.name}</h1>
        </div>
        <ol className="wk-steps">
          {[
            ['plan', 'Plan'],
            ['live', 'On track'],
            ['report', 'Report'],
          ].map(([id, label]) => (
            <li key={id} className={step === id ? 'on' : ''}>
              {label}
            </li>
          ))}
        </ol>
        {step === 'plan' && (
          <button className="btn" onClick={() => onDone(c)}>
            ← Back to HQ
          </button>
        )}
      </header>

      {step === 'plan' && (
        <div className="wk-body">
          <div className="grid-2">
            <section className="card">
              <h3>The circuit</h3>
              <TrackCard track={track} c={c} />
              <p className="muted small">
                About {SESSION_LAPS} laps of track time for each car. Give the two cars different set-ups to compare them, and change them from the pit wall during the day (the car comes
                in for the change). Every lap teaches your engineer more about what this circuit wants: {base}% so far this season.
              </p>
            </section>
            <section className="card">
              <h3>Prototype parts</h3>
              {c.team.rnd.length ? (
                <>
                  <label className="field check">
                    <input type="checkbox" checked={proto} onChange={(e) => setProto(e.target.checked)} />
                    <span>Run the R&amp;D parts still being built</span>
                  </label>
                  <ul className="prog-list">
                    {c.team.rnd.map((p) => (
                      <li key={p.id}>
                        <b>{C.PROJECTS[p.size].name}</b>, {C.PARTS[p.part].toLowerCase()}: about +{p.gain}
                        {p.tested ? ' (already tested)' : ''}
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">See what they’re worth on track. After three or more laps on them, each project’s risk of disappointing is halved.</p>
                </>
              ) : (
                <p className="muted small">No R&amp;D projects are running, so there’s nothing new to try. Start one on the Car &amp; R&amp;D tab.</p>
              )}
              <p className="muted small">
                Booking costs <b>{money(C.testDayCost(c))}</b> and puts about a quarter of a race on the engine and gearbox.
              </p>
            </section>
          </div>
          <section className="card">
            <h3>Who drives</h3>
            <Lineup c={c} lineup={lineup} onChange={setLineup} />
            <p className="muted small">A test day is a good chance to give the reserve some laps.</p>
          </section>
          <div className="grid-2">
            {mine.map((d, k) => (
              <section key={d.id} className="card">
                <h3 className="plan-head">
                  <Helmet id={d.id} color={c.team.color} color2={c.team.color2} size={28} />
                  {d.name} <Traits traits={d.traits} short />
                </h3>
                <SetupPanel setup={setups[k]} track={track} knowledge={base} onChange={(s) => setSetups((ss) => ss.map((x, i) => (i === k ? s : x)))} />
              </section>
            ))}
          </div>
          <div className="wk-foot">
            <button className="btn primary big" onClick={start} disabled={!C.canTestDay(c)}>
              Pay {money(C.testDayCost(c))} and go out on track →
            </button>
          </div>
        </div>
      )}

      {step === 'report' && report && (
        <div className="wk-body">
          <section className="card">
            <h3>Test report</h3>
            <p>
              {report.laps} timed laps. Set-up data for this circuit: <b>{report.before}%</b> → <b>{Math.min(100, Math.round(report.before + report.learned))}%</b>.
              {report.best && (
                <>
                  {' '}
                  The engineers’ pick: <b>wing {report.best.wing}, suspension {report.best.susp}</b> (what you’ll start with when you race here this season).
                </>
              )}
            </p>
          </section>
          <div className="grid-2">
            {report.cars.map((car) => (
              <section key={car.id} className="card">
                <h3 className="plan-head">
                  <Helmet id={car.id} color={c.team.color} color2={c.team.color2} size={28} />
                  {car.driver.name}
                  <span className="muted small">
                    {car.laps} laps · best {car.best ? fmtLap(car.best) : 'no time'}
                  </span>
                </h3>
                <LapTable log={car.log} track={track} />
              </section>
            ))}
          </div>
          <SetupSummary cars={report.cars} track={track} />
          <div className="wk-foot">
            <button className="btn primary big" onClick={done}>
              Back to HQ →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function LapTable({ log }) {
  if (!log?.length) return <p className="muted small">No timed laps.</p>
  const best = Math.min(...log.filter((l) => !l.inLap).map((l) => l.time))
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Lap</th>
          <th>Time</th>
          <th>S1</th>
          <th>S2</th>
          <th>S3</th>
          <th>Tyre</th>
          <th>Set-up</th>
        </tr>
      </thead>
      <tbody>
        {log.map((l, i) => (
          <tr key={i} className={l.time === best ? 'mine' : ''}>
            <td className="pos">{l.lap}</td>
            <td className="num">
              {fmtLap(l.time)}
              {l.inLap && <span className="muted small" title="Into the pits: slower, and not used to judge the set-up"> in</span>}
            </td>
            {[0, 1, 2].map((k) => (
              <td key={k} className="num muted">
                {l.sectors?.[k] ? l.sectors[k].toFixed(2) : '—'}
              </td>
            ))}
            <td className="muted small">
              {l.tyre[0].toUpperCase()} ({l.age})
            </td>
            <td className="muted small">{l.setup ? `W${l.setup.wing} · S${l.setup.susp}` : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// every set-up that was tried, with its best lap (both drivers)
function SetupSummary({ cars, track }) {
  const by = new Map()
  for (const car of cars)
    for (const l of car.log ?? []) {
      if (!l.setup || l.inLap) continue
      const key = `${l.setup.wing}/${l.setup.susp}`
      const cur = by.get(key) ?? { setup: l.setup, best: Infinity, laps: 0, drivers: new Set() }
      cur.best = Math.min(cur.best, l.time)
      cur.laps++
      cur.drivers.add(car.driver.short)
      by.set(key, cur)
    }
  // the engineers rank the set-ups that got enough clean laps (two or more) from all the data
  const rows = [...by.values()].sort((a, b) => (b.laps >= 2) - (a.laps >= 2) || setupScore(b.setup, track) - setupScore(a.setup, track))
  if (!rows.length) return null
  return (
    <section className="card">
      <h3>Set-ups tried</h3>
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Wing</th>
            <th>Suspension</th>
            <th>Laps</th>
            <th>Best lap</th>
            <th>Drivers</th>
            <th>Engineer’s view</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i === 0 && r.laps >= 2 ? 'mine' : ''}>
              <td className="num">{r.setup.wing}</td>
              <td className="num">{r.setup.susp}</td>
              <td className="num">{r.laps}</td>
              <td className="num">{fmtLap(r.best)}</td>
              <td className="muted small">{[...r.drivers].join(', ')}</td>
              <td className="muted small">{r.laps < 2 ? 'Not enough clean laps to judge' : i === 0 ? 'The engineers’ pick' : 'Not as good'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Lap times also depend on the driver, the tyres’ age and the fuel, so the engineers look at all the data, not just the fastest lap.</p>
    </section>
  )
}
