import { useMemo, useState } from 'react'
import * as C from '../game/career.js'
import { SERIES, TYRES } from '../game/series.js'
import { raceLaps } from '../game/tracks.js'
import { createRace, qualifying, results, fmtLap, baseLapTime } from '../game/race.js'
import RaceView, { TyreDot } from '../components/RaceView.jsx'
import { TrackCard, MoneyLines } from './HQ.jsx'
import Helmet from '../components/Helmet.jsx'
import Traits from '../components/Traits.jsx'
import SetupPanel from '../components/SetupPanel.jsx'
import Lineup from '../components/Lineup.jsx'
import { Forecast } from '../components/Weather.jsx'
import { isWetTyre, weatherWord, wetPenalty } from '../game/weather.js'

const money = C.fmtMoney
const clone = (s) => ({ ...s, stops: s.stops.map((x) => ({ ...x })) })
const MAX_STOPS = 3

// a plan is fine when the stops are in order, inside the race, and use two different tyres
function checkPlan(plan, laps) {
  const used = new Set([plan.start, ...plan.stops.map((s) => s.tyre)])
  const laps_ = plan.stops.map((s) => s.lap)
  const inOrder = laps_.every((l, i) => l >= 1 && l <= laps - 1 && (i === 0 || l > laps_[i - 1]))
  return { twoTyres: used.size >= 2 || [...used].some(isWetTyre), inOrder }
}

// The race weekend: practice -> strategy -> qualifying -> the race -> results
export default function Weekend({ career: c, setCareer, onDone, test = null }) {
  // test lab: custom race length, start position, and where the weekend starts
  const baseSeries = SERIES[c.series]
  // fixed for the whole weekend (the career moves on to the next round when the race ends)
  const [track] = useState(() => C.nextTrack(c))
  // the race runs the official number of laps on an official circuit (the test lab can still set its own)
  const series = { ...baseSeries, laps: test?.laps || raceLaps(baseSeries, track) }
  const [round] = useState(c.round)
  const presets = useMemo(() => C.strategyPresets(series.laps), [series.laps])
  const [step, setStep] = useState(test?.start ?? 'practice')
  const [practiceRace, setPracticeRace] = useState(null)
  const [report, setReport] = useState(null) // what practice gave each of your drivers
  const [plans, setPlans] = useState(() => [clone(presets[0]), clone(presets[1])])
  // wing and suspension for each car (the engineers start from the best set-up a test day found, or the textbook one)
  const [setups, setSetups] = useState(() => {
    const s = C.startingSetup(c, C.nextTrack(c))
    return [{ ...s }, { ...s }]
  })
  const [grid, setGrid] = useState(null)
  const [race, setRace] = useState(null)
  const [res, setRes] = useState(null)
  const [after, setAfter] = useState(null)
  const [radioLog, setRadioLog] = useState([]) // the race's team radio, shown with the results
  // the weekend's weather, and the two drivers who race (out of three)
  const [weather] = useState(() => C.weatherFor(c, series.laps))
  const [lineup, setLineup] = useState(() => C.raceLineup(c))
  const mine = lineup.map((id) => c.drivers[id])

  const startPractice = () => {
    const ent = C.entrants(c, plans, {}, setups, lineup)
    setPracticeRace(
      createRace({ series, track, entrants: ent, seed: Math.floor(Math.random() * 1e9), practice: Math.round(baseLapTime(series, track) * 7), weather: new Array(12).fill(weather.practice) }),
    )
    setStep('practiceLive')
  }
  const endPractice = (r) => {
    const order = [...r.cars].sort((a, b) => (a.bestLap ?? 1e9) - (b.bestLap ?? 1e9))
    const rep = {}
    for (const car of r.cars.filter((x) => x.isPlayer))
      rep[car.id] = { data: { ...car.data }, prep: C.prepFromPractice(car.data), best: car.bestLap, pos: order.indexOf(car) + 1, laps: car.laps ?? 0 }
    setReport(rep)
    // keep the set-ups the cars ended practice with
    setSetups((ss) => ss.map((s, k) => {
      const car = r.cars.find((x) => x.id === lineup[k])
      return car ? { ...(car.setupNext ?? car.setup ?? s) } : s
    }))
    setStep('strategy')
  }
  const playerPrep = () => Object.fromEntries(Object.entries(report ?? {}).map(([id, r]) => [id, r.prep]))
  const tyreKnow = Math.max(0, ...Object.values(report ?? {}).map((r) => r.data.tyres))

  const runQualifying = () => {
    const ent = C.entrants(c, plans, playerPrep(), setups, lineup)
    let q = qualifying({ series, track, entrants: ent, seed: Math.floor(Math.random() * 1e9), rain: weather.quali })
    // test lab: put your cars where you want them on the grid
    if (test?.grid === 'pole' || test?.grid === 'back') {
      const mineQ = q.filter((x) => ent.find((e) => e.id === x.id)?.isPlayer)
      const rest = q.filter((x) => !mineQ.includes(x))
      q = test.grid === 'pole' ? [...mineQ, ...rest] : [...rest, ...mineQ]
    }
    setGrid({ ent, q })
    setStep('quali')
  }
  const startRace = () => {
    // your start tyres can still change on the grid (when it rains)
    const byId = Object.fromEntries(grid.ent.map((e) => [e.id, e.isPlayer ? { ...e, strategy: { ...e.strategy, start: plans[lineup.indexOf(e.id)]?.start ?? e.strategy.start } } : e]))
    const ordered = grid.q.map((x) => byId[x.id])
    setRace(createRace({ series, track, entrants: ordered, laps: series.laps, seed: Math.floor(Math.random() * 1e9), weather: weather.race }))
    setStep('race')
  }
  const finish = (r) => {
    const out = results(r)
    const next = C.applyResults(c, out)
    setRes(out)
    setRadioLog([...(r.radio ?? [])])
    setAfter(next)
    setCareer(next) // saved straight away
    setStep('results')
  }

  // separate keys: the race must not reuse the practice session's view (its start lights, camera, timers)
  if (step === 'race') return <RaceView key="race" race={race} trackDef={track} onFinish={finish} debug={!!test} />
  if (step === 'practiceLive')
    return <RaceView key="practice" race={practiceRace} trackDef={track} onFinish={endPractice} debug={!!test} knowledgeOf={(car) => C.practiceKnowledge(c, track.id, car.data.setup)} />

  return (
    <div className="weekend" style={{ '--c': c.team.color, '--s': series.color }}>
      <header className="wk-head">
        <div>
          <div className="muted small">
            {series.name} · Round {round + 1} of {c.calendar.length}
          </div>
          <h1>
            {track.name}
            {track.official && <span className="official-tag" title="Set up from the official Formula 1 data: numbered turns, sectors, DRS and the speed trap">OFFICIAL</span>}
          </h1>
        </div>
        <ol className="wk-steps">
          {[
            ['practice', 'Practice'],
            ['strategy', 'Strategy'],
            ['quali', 'Qualifying'],
            ['race', 'Race'],
            ['results', 'Results'],
          ].map(([id, label]) => (
            <li key={id} className={step === id ? 'on' : ''}>
              {label}
            </li>
          ))}
        </ol>
        {(step === 'strategy' || step === 'practice') && (
          <button className="btn" onClick={() => onDone(c)}>
            {test ? '← Back to the test lab' : '← Back to HQ'}
          </button>
        )}
      </header>

      {step === 'practice' && (
        <div className="wk-body">
          <div className="grid-2">
            <section className="card">
              <h3>Who races this weekend</h3>
              <Lineup c={c} lineup={lineup} onChange={setLineup} />
              <p className="muted small">Two of your three drivers race; the reserve is paid a reserve’s fee. You can still change this on the strategy screen.</p>
            </section>
            <section className="card">
              <h3>The forecast</h3>
              <Forecast weather={weather} />
              {weather.practice > 0 && <p className="warn">It’s wet for practice: the team runs intermediates or wets as needed.</p>}
            </section>
          </div>
          <div className="grid-2">
            <section className="card">
              <h3>The circuit</h3>
              <TrackCard track={track} c={c} laps={series.laps} />
            </section>
            <section className="card">
              <h3>Free practice</h3>
              <p>
                About seven laps to get ready for the weekend. On the pit wall, give each driver a programme (they can switch during the session):
              </p>
              <ul className="prog-list">
                <li>
                  <b>Set-up work</b>: try changes to the car. A faster car in qualifying and the race, and your engineer learns what wing and suspension the circuit wants.
                </li>
                <li>
                  <b>Long run</b>: laps on used tyres. Learn how they wear: less wear in the race, and exact tyre life on the strategy screen.
                </li>
                <li>
                  <b>Quali sim</b>: flat out on fresh softs. Quicker in qualifying and fewer mistakes.
                </li>
              </ul>
              <p className="muted small">Skip it and the team runs a normal programme: you get the usual set-up, but nothing extra.</p>
              <div className="wk-foot">
                <button className="btn" onClick={() => setStep('strategy')}>
                  Skip practice
                </button>
                <button className="btn primary big" onClick={startPractice}>
                  Start practice →
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {step === 'strategy' && (
        <div className="wk-body">
          <div className="grid-2">
            <section className="card">
              <h3>Who races</h3>
              <Lineup c={c} lineup={lineup} onChange={setLineup} />
            </section>
            <section className="card">
              <h3>The forecast</h3>
              <Forecast weather={weather} />
              <p className="muted small">
                In the rain: intermediates for a damp track, full wets for standing water. If you use either in the race, you don’t have to use two different dry tyres. On race day,
                you can still change your start tyres on the grid.
              </p>
            </section>
          </div>
          {report && (
            <section className="card">
              <h3>Practice report</h3>
              <div className="grid-2 tight">
                {mine.map((d) => {
                  const r = report[d.id]
                  if (!r) return null
                  const gainPace = Math.max(0, r.prep.pace - C.BASE_PREP.pace) * 100
                  return (
                    <div key={d.id} className="report">
                      <div className="report-head">
                        <Helmet id={d.id} color={c.team.color} color2={c.team.color2} size={30} />
                        <b>{d.name}</b>
                        <span className="muted small">
                          P{r.pos} on times · {r.best ? fmtLap(r.best) : 'no time'} · {r.laps} laps
                        </span>
                      </div>
                      {[
                        ['setup', 'Set-up'],
                        ['tyres', 'Tyre data'],
                        ['quali', 'Quali prep'],
                      ].map(([k, label]) => (
                        <div key={k} className="tl">
                          <span>{label}</span>
                          <i className="tl-bar">
                            <em style={{ width: `${r.data[k]}%`, background: r.data[k] >= 100 ? '#22c55e' : '#38bdf8' }} />
                          </i>
                          <b>{r.data[k]}%</b>
                        </div>
                      ))}
                      <p className="muted small">
                        {gainPace > 0 ? `Car ${gainPace.toFixed(2)}% quicker than a standard set-up. ` : 'Standard set-up. '}
                        {r.prep.wear < C.BASE_PREP.wear ? `Tyre wear −${Math.round((1 - r.prep.wear) * 100)}%. ` : ''}
                        {r.prep.qualiMistake < C.BASE_PREP.qualiMistake ? 'Sharper in qualifying.' : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
          <div className="grid-2">
            <section className="card">
              <h3>The circuit</h3>
              <TrackCard track={track} c={c} laps={series.laps} />
            </section>
            <section className="card">
              <h3>Tyres</h3>
              <div className="tyre-info">
                {Object.entries(TYRES).map(([id, t]) => (
                  <div key={id}>
                    <TyreDot tyre={id} /> <b>{t.name}</b>{' '}
                    <span className="muted small">
                      {id === 'inter' ? 'for a damp or drying track · slow and wears fast when it’s dry' : id === 'wet' ? 'for heavy rain and standing water · overheats on a dry track' : (
                      <>
                      {id === 'soft' ? 'fastest, wears quickly' : id === 'medium' ? 'the all-rounder' : 'slowest, lasts longest'} ·{' '}
                      {tyreKnow >= 50
                        ? `good for ${Math.round(t.life * series.laps * (1 / track.wear))} laps (from your long runs)`
                        : `good for roughly ${Math.max(1, Math.round(t.life * series.laps * (1 / track.wear)) - 2)}–${Math.round(t.life * series.laps * (1 / track.wear)) + 2} laps`}
                      </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <p className="muted small">Every car must use at least two different dry tyres in the race, or gets a 25 second penalty (unless it runs intermediates or wets).</p>
            </section>
          </div>
          <div className="grid-2">
            {mine.map((d, k) => (
              <section key={d.id} className="card">
                <h3 className="plan-head">
                  <Helmet id={d.id} color={c.team.color} color2={c.team.color2} size={28} />
                  Set-up: {d.name}
                </h3>
                <SetupPanel
                  setup={setups[k]}
                  track={track}
                  knowledge={C.practiceKnowledge(c, track.id, report?.[d.id]?.data.setup ?? 0)}
                  onChange={(s) => setSetups((ss) => ss.map((x, i) => (i === k ? s : x)))}
                />
                {k === 0 && (
                  <p className="muted small">
                    More wing: grip in the corners and kinder to the tyres, but slower on the straights. Street circuits like a soft car. Set-up work in practice, and a test day
                    here, tell your engineer what this circuit wants.
                  </p>
                )}
              </section>
            ))}
          </div>
          <div className="grid-2">
            {mine.map((d, k) => (
              <PlanEditor
                key={d.id}
                driver={d}
                color={c.team.color}
                color2={c.team.color2}
                plan={plans[k]}
                presets={presets}
                laps={series.laps}
                onChange={(p) => setPlans((ps) => ps.map((x, i) => (i === k ? p : x)))}
              />
            ))}
          </div>
          <div className="wk-foot">
            <button className="btn primary big" onClick={runQualifying} disabled={plans.some((p) => !checkPlan(p, series.laps).inOrder)}>
              Go to qualifying →
            </button>
          </div>
        </div>
      )}

      {step === 'quali' && grid && (
        <div className="wk-body">
          <GridConditions weather={weather} mine={mine} plans={plans} setPlans={setPlans} c={c} />
          <section className="card">
            <h3>
              Qualifying: the grid{' '}
              {weather.quali > 0.12 && (
                <span className="muted small">
                  · {weatherWord(weather.quali)}: a wet qualifying
                </span>
              )}
            </h3>
            <table className="tbl grid-tbl">
              <tbody>
                {grid.q.map((x, i) => {
                  const e = grid.ent.find((y) => y.id === x.id)
                  return (
                    <tr key={x.id} className={e.isPlayer ? 'mine' : ''}>
                      <td className="pos">{i + 1}</td>
                      <td className="who">
                        <Helmet id={e.id} color={e.color} color2={e.color2} size={24} />
                        <span className="flag">{e.driver.flag}</span> {e.driver.name}
                      </td>
                      <td className="muted">{e.team}</td>
                      <td className="num">{i === 0 ? fmtLap(x.time) : `${x.time - grid.q[0].time >= 0 ? '+' : '−'}${Math.abs(x.time - grid.q[0].time).toFixed(3)}`}</td>
                      <td>
                        <TyreDot tyre={e.strategy.start} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
          <div className="wk-foot">
            <button className="btn primary big" onClick={startRace}>
              Lights out: start the race →
            </button>
          </div>
        </div>
      )}

      {step === 'results' && res && after && (
        <div className="wk-body">
          <div className="grid-2">
            <section className="card">
              <h3>Race result</h3>
              <table className="tbl">
                <tbody>
                  {res.map((r) => {
                    const d = after.drivers[r.id]
                    const t = C.teamById(after, r.teamId)
                    return (
                      <tr key={r.id} className={r.teamId === 'player' ? 'mine' : ''}>
                        <td className="pos">{r.dnf ? 'DNF' : r.pos}</td>
                        <td className="who">
                          <Helmet id={r.id} color={t?.color} color2={t?.color2} size={24} />
                          <span className="flag">{d?.flag}</span> {d?.name}
                          {r.fastest && <span className="fl" title="Fastest lap">⏱</span>}
                        </td>
                        <td className="num muted">{r.dnf ? '' : r.pos === 1 ? `${r.laps} laps` : r.gap >= 0 ? `+${r.gap.toFixed(1)}s` : ''}</td>
                        <td className="num muted">{r.stops} stop{r.stops === 1 ? '' : 's'}</td>
                        <td className="num">{r.points ? <b>+{r.points}</b> : ''}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
            <section className="card">
              <h3>The money</h3>
              <MoneyLines last={after.lastRace} />
              {after.lastRace.sponsorLines.length > 0 && (
                <ul className="news">
                  {after.lastRace.sponsorLines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              )}
              {after.lastRace.injuries?.length > 0 && (
                <ul className="news">
                  {after.lastRace.injuries.map((j) => (
                    <li key={j.id} className={j.teamId === 'player' ? 'warn' : ''}>
                      🚑 {after.drivers[j.id]?.name} ({C.teamById(after, j.teamId)?.name}) is injured: out for {j.races === 1 ? 'the next race' : `${j.races} races`}.
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted small">
                Reputation {after.lastRace.repChange >= 0 ? '+' : ''}
                {after.lastRace.repChange} · budget now <b>{money(after.team.budget)}</b>
              </p>
              <div className="wk-foot">
                <button className="btn primary big" onClick={() => onDone(after)}>
                  {test ? 'Back to the test lab →' : 'Back to HQ →'}
                </button>
              </div>
            </section>
          </div>
          {radioLog.length > 0 && (
            <section className="card">
              <h3>Team radio</h3>
              <div className="radio-log">
                {radioLog.map((m) => (
                  <div key={m.id} className={`radio-msg ${m.who} ${m.mood}`}>
                    <span className="radio-who">{m.who === 'team' ? '📻' : '🎙'} {m.name}</span>
                    <span className="radio-text">{m.text}</span>
                    <span className="radio-lap">L{m.lap}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function PlanEditor({ driver, plan, presets, laps, onChange, color, color2 }) {
  const check = checkPlan(plan, laps)
  const set = (fn) => {
    const p = clone(plan)
    fn(p)
    p.id = 'custom'
    onChange(p)
  }
  const TyreSelect = ({ value, onPick }) => (
    <span className="tyre-select">
      {Object.keys(TYRES).map((t) => (
        <button key={t} className={value === t ? 'on' : ''} onClick={() => onPick(t)} title={TYRES[t].name}>
          <TyreDot tyre={t} />
        </button>
      ))}
    </span>
  )
  return (
    <section className="card plan">
      <h3 className="plan-head">
        <Helmet id={driver.id} color={color} color2={color2} size={34} />
        {driver.name} <span className="flag">{driver.flag}</span>
        <Traits traits={driver.traits} short />
      </h3>
      <div className="presets">
        {presets.map((p) => (
          <button key={p.id} className={`seg-btn small${plan.id === p.id ? ' on' : ''}`} onClick={() => onChange(clone(p))}>
            {p.name}
          </button>
        ))}
      </div>
      <div className="plan-row">
        <span className="plan-label">Start on</span>
        <TyreSelect value={plan.start} onPick={(t) => set((p) => (p.start = t))} />
      </div>
      {plan.stops.map((s, i) => (
        <div key={i} className="plan-row">
          <span className="plan-label">Stop {i + 1}: lap</span>
          <input
            type="number"
            min={1}
            max={laps - 1}
            value={s.lap}
            onChange={(e) => set((p) => (p.stops[i].lap = Math.max(1, Math.min(laps - 1, Number(e.target.value) || 1))))}
          />
          <span className="plan-label">→</span>
          <TyreSelect value={s.tyre} onPick={(t) => set((p) => (p.stops[i].tyre = t))} />
          <button className="btn small" onClick={() => set((p) => p.stops.splice(i, 1))} title="Remove this stop">
            ✕
          </button>
        </div>
      ))}
      {plan.stops.length < MAX_STOPS && (
        <button
          className="btn small"
          onClick={() => set((p) => p.stops.push({ lap: Math.min(laps - 1, (p.stops.at(-1)?.lap ?? Math.round(laps / 3)) + Math.round(laps / 4)), tyre: 'medium' }))}
        >
          + Add a stop
        </button>
      )}
      {!check.twoTyres && <p className="warn">Only one tyre type: that’s a 25 second penalty unless you change it during the race.</p>}
      {!check.inOrder && <p className="warn">The stop laps need to be in order, between lap 1 and lap {laps - 1}.</p>}
      <p className="muted small">You can still change plans during the race: call your driver in from the pit wall at any time.</p>
    </section>
  )
}

// race day: what the sky is doing on the grid, and your start tyres (change them if it's raining)
function GridConditions({ weather, mine, plans, setPlans, c }) {
  const rain = weather.race[0] ?? 0
  const wet = Math.min(1, rain * 1.15)
  const best = ['soft', 'medium', 'hard', 'inter', 'wet'].reduce((a, t) => (wetPenalty(t, wet) < wetPenalty(a, wet) ? t : a), 'medium')
  return (
    <section className={`card${rain > 0.12 ? ' grid-wet' : ''}`}>
      <h3>Race day: on the grid</h3>
      <p>
        {rain > 0.12 ? (
          <>
            <b>{weatherWord(rain)}</b> on the grid. The track is wet: {TYRES[best].name.toLowerCase()}s are the tyre to start on.
          </>
        ) : (
          <>
            <b>Dry</b> on the grid.{weather.forecast.race >= 40 ? ' Rain is still in the forecast: keep an eye on the radar during the race.' : ''}
          </>
        )}
      </p>
      <div className="grid-2 tight">
        {mine.map((d, k) => (
          <div key={d.id} className="plan-row">
            <Helmet id={d.id} color={c.team.color} color2={c.team.color2} size={24} />
            <span className="plan-label">{d.name.split(' ').at(-1)} starts on</span>
            <span className="tyre-select">
              {Object.keys(TYRES).map((t) => (
                <button key={t} className={plans[k].start === t ? 'on' : ''} onClick={() => setPlans((ps) => ps.map((p, i) => (i === k ? { ...p, start: t } : p)))} title={TYRES[t].name}>
                  <TyreDot tyre={t} />
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
