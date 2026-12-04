import { useState } from 'react'
import * as C from '../game/career.js'
import { SERIES, CAREERS } from '../game/series.js'
import { TRACKS, SEASON_TRACKS, raceLaps } from '../game/tracks.js'
import { carScore } from '../game/race.js'
import Showroom from '../components/Showroom.jsx'
import Helmet from '../components/Helmet.jsx'
import Traits from '../components/Traits.jsx'
import { carNumber } from '../components/scene/car.js'
import { Forecast } from '../components/Weather.jsx'
import Lineup from '../components/Lineup.jsx'

const TABS = [
  ['overview', 'Overview'],
  ['drivers', 'Drivers'],
  ['car', 'Car & R&D'],
  ['testing', 'Test day'],
  ['staff', 'Staff'],
  ['standings', 'Standings'],
  ['calendar', 'Calendar'],
]
const money = C.fmtMoney
const trackOf = (id) => TRACKS.find((t) => t.id === id)

const Bar = ({ value, max = 100, color = 'var(--accent)', marks = [] }) => (
  <div className="bar">
    <span style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
    {marks.map((m) => (
      <i key={m.label} className="bar-mark" style={{ left: `${(m.value / max) * 100}%` }} title={`${m.label}: ${Math.round(m.value)}`} />
    ))}
  </div>
)
const Stars = ({ n, max = 5 }) => (
  <span className="stars">
    {Array.from({ length: max }, (_, i) => (
      <i key={i} className={i < n ? 'on' : ''} />
    ))}
  </span>
)

// The team's headquarters: everything between races
export default function HQ({ career: c, setCareer, onRace, onQuit, onTestDay }) {
  const [tab, setTab] = useState('overview')
  const series = SERIES[c.series]
  const track = C.nextTrack(c)
  const tierNo = c.tierIndex + 1

  return (
    <div className="hq" style={{ '--c': c.team.color, '--c2': c.team.color2, '--s': series.color }}>
      <header className="hq-head">
        <div className="hq-team">
          <span className="hq-swatch" />
          <div>
            <div className="hq-name">{c.team.name}</div>
            <div className="hq-sub">
              <span className="series-tag">{series.name}</span> Season {c.season} · {c.year} · tier {tierNo}/{c.tiers.length}
            </div>
          </div>
        </div>
        <div className="hq-stats">
          <div className="stat">
            <span>Budget</span>
            <b className={c.team.budget < 0 ? 'neg' : ''}>{money(c.team.budget)}</b>
          </div>
          <div className="stat">
            <span>Reputation</span>
            <b>{c.team.reputation}</b>
          </div>
          <div className="stat">
            <span>Round</span>
            <b>
              {Math.min(c.round + 1, c.calendar.length)}/{c.calendar.length}
            </b>
          </div>
        </div>
        <button className="btn" onClick={onQuit} title="Your career is saved automatically">
          Save & quit
        </button>
      </header>

      <nav className="hq-tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <div className="spacer" />
        {c.phase === 'season' && track && (
          <button className="btn primary race-cta" onClick={onRace}>
            Race weekend: {track.name} →
          </button>
        )}
      </nav>

      <main className="hq-body">
        {tab === 'overview' && <Overview c={c} />}
        {tab === 'drivers' && <Drivers c={c} setCareer={setCareer} />}
        {tab === 'car' && <Car c={c} setCareer={setCareer} />}
        {tab === 'testing' && <TestDayTab c={c} onTestDay={onTestDay} />}
        {tab === 'staff' && <Staff c={c} setCareer={setCareer} />}
        {tab === 'standings' && <Standings c={c} />}
        {tab === 'calendar' && <Calendar c={c} />}
      </main>

      {c.phase === 'preseason' && <Sponsors c={c} setCareer={setCareer} />}
      {c.phase === 'seasonEnd' && <SeasonEnd c={c} setCareer={setCareer} />}
      {c.phase === 'gameover' && <GameOver c={c} onQuit={onQuit} />}
    </div>
  )
}

// ---------------- Overview ----------------
function Overview({ c }) {
  const track = C.nextTrack(c)
  const last = c.lastRace
  const table = C.teamTable(c)
  const myPos = table.findIndex((r) => r.team.id === 'player') + 1
  const field = c.teams
  const avg = (p) => field.reduce((a, t) => a + t.car[p], 0) / field.length
  return (
    <div className="grid-2">
      <section className="card car-card">
        <h3>Your car</h3>
        <Showroom color={c.team.color} color2={c.team.color2} number={carNumber(c.team.drivers[0])} height={210} zoom={1.2} />
        <div className="mini-parts">
          {Object.entries(C.PARTS).map(([part, label]) => (
            <div key={part} className="mini-part">
              <span>{label}</span>
              <Bar value={c.team.car[part]} color={c.team.car[part] >= avg(part) ? '#22c55e' : '#f97316'} marks={[{ label: 'Field average', value: avg(part) }]} />
              <b>{Math.round(c.team.car[part])}</b>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <h3>Next race</h3>
        {track ? (
          <>
            <TrackCard track={track} c={c} />
            {c.phase === 'season' && <Forecast weather={C.weatherFor(c)} compact />}
          </>
        ) : (
          <p className="muted">The season is over.</p>
        )}
      </section>
      <section className="card">
        <h3>Championship</h3>
        <div className="big-num">
          P{myPos}
          <small> of {table.length} teams · {table[myPos - 1].points} pts</small>
        </div>
        <p className="muted small">
          {c.tierIndex < c.tiers.length - 1
            ? `Finish in the top 3 to move up to ${SERIES[c.tiers[c.tierIndex + 1]].name}.`
            : 'This is the top. Win the teams’ championship.'}
        </p>
        <MiniTable rows={table.slice(0, 5)} />
      </section>
      {last && (
        <section className="card">
          <h3>Last race: {last.track}</h3>
          <LastRace c={c} last={last} />
        </section>
      )}
      <section className="card">
        <h3>News</h3>
        <ul className="news">
          {c.news.slice(0, 8).map((n) => (
            <li key={n.id}>
              <span className="muted">S{n.season}</span> {n.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function TrackCard({ track, c, laps }) {
  const series = SERIES[c.series]
  const rate = (v) => (v > 0.66 ? 'High' : v > 0.4 ? 'Medium' : 'Low')
  return (
    <div className="track-card">
      <TrackShape track={track} />
      <div>
        <div className="tc-name">
          {track.name}
          {track.official && <span className="official-tag" title="Set up from the official Formula 1 data: numbered turns, sectors, DRS and the speed trap">OFFICIAL</span>}
        </div>
        <div className="muted small">
          {track.flag} {track.country} · {(track.length / 1000).toFixed(1)} km · {laps ?? raceLaps(series, track)} laps
        </div>
        <dl className="tc-facts">
          <dt>Overtaking</dt>
          <dd>{rate(track.overtaking)}</dd>
          <dt>Tyre wear</dt>
          <dd>{track.wear > 1.1 ? 'High' : track.wear < 0.95 ? 'Low' : 'Medium'}</dd>
          <dt>Suits</dt>
          <dd>{track.power > 0.55 ? 'Power' : track.power < 0.45 ? 'Aero & handling' : 'Balanced cars'}</dd>
          {track.street && (
            <>
              <dt>Type</dt>
              <dd>Street circuit</dd>
            </>
          )}
          {track.official && (
            <>
              <dt>Turns</dt>
              <dd>{track.turns.length}</dd>
              <dt>DRS</dt>
              <dd>
                {track.drs.zones.length} zones, {track.drs.detections.length} detection points
              </dd>
              <dt>Lap record</dt>
              <dd>
                {track.facts.record.time} {track.facts.record.driver} ({track.facts.record.year})
              </dd>
            </>
          )}
        </dl>
        {track.official && (
          <div className="muted small tc-real">
            The real race: {track.facts.laps} laps, {track.facts.raceKm} km. First Grand Prix {track.facts.firstGP}.
          </div>
        )}
      </div>
    </div>
  )
}

export function TrackShape({ track, size = 120 }) {
  const xs = track.points.map((p) => p[0])
  const ys = track.points.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const s = 100 / Math.max(x1 - x0, y1 - y0)
  const pts = track.points.map((p) => `${((p[0] - x0) * s + 10).toFixed(1)},${((p[1] - y0) * s + 10).toFixed(1)}`).join(' ')
  return (
    <svg className="track-shape" viewBox="0 0 120 120" width={size} height={size}>
      <polygon points={pts} fill="none" stroke="#e5e7eb" strokeWidth="5" strokeLinejoin="round" />
      <polygon points={pts} fill="none" stroke="#1f2430" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

function MiniTable({ rows }) {
  return (
    <table className="tbl compact">
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team.id} className={r.team.id === 'player' ? 'mine' : ''}>
            <td className="pos">{i + 1}</td>
            <td>
              <span className="chip" style={{ background: r.team.color }} />
              {r.team.name}
            </td>
            <td className="num">{r.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LastRace({ c, last }) {
  const mine = last.res.filter((r) => r.teamId === 'player')
  return (
    <>
      <div className="last-mine">
        {mine.map((r) => (
          <div key={r.id}>
            <b>{r.dnf ? 'DNF' : `P${r.pos}`}</b> {c.drivers[r.id]?.name} {r.points ? <span className="pts">+{r.points} pts</span> : null}
          </div>
        ))}
      </div>
      <MoneyLines last={last} />
    </>
  )
}

export function MoneyLines({ last }) {
  return (
    <dl className="money-lines">
      <dt>Prize & sponsor money</dt>
      <dd className="pos-money">+{money(last.income)}</dd>
      {last.bonus > 0 && (
        <>
          <dt>Sponsor bonuses</dt>
          <dd className="pos-money">+{money(last.bonus)}</dd>
        </>
      )}
      <dt>Salaries, staff & running costs</dt>
      <dd className="neg">−{money(last.costs)}</dd>
      <dt>
        <b>Net</b>
      </dt>
      <dd>
        <b className={last.income + last.bonus - last.costs < 0 ? 'neg' : 'pos-money'}>{money(last.income + last.bonus - last.costs)}</b>
      </dd>
    </dl>
  )
}

// ---------------- Drivers ----------------
function DriverStats({ d }) {
  return (
    <div className="dstats">
      {[
        ['Pace', d.pace],
        ['Racecraft', d.racecraft],
        ['Consistency', d.consistency],
      ].map(([k, v]) => (
        <div key={k} className="dstat">
          <span>{k}</span>
          <Bar value={v} color={v >= 75 ? '#22c55e' : v >= 55 ? '#eab308' : '#f97316'} />
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
const potentialText = (d) => {
  const room = d.potential - d.pace
  return room >= 15 ? 'Big potential' : room >= 7 ? 'Can improve' : 'Near their best'
}

function Drivers({ c, setCareer }) {
  const [signing, setSigning] = useState(null)
  const mine = c.team.drivers.map((id) => c.drivers[id])
  const lineup = C.raceLineup(c)
  const market = c.market.map((id) => c.drivers[id]).sort((a, b) => C.driverRating(b) - C.driverRating(a))
  const locked = c.phase === 'seasonEnd' || c.phase === 'gameover'
  return (
    <div className="stack">
      <section className="card">
        <h3>Race line-up</h3>
        <p className="muted small">
          Two drivers race, one is the reserve (paid {Math.round(C.RESERVE_PAY * 100)}% of their salary for races they sit out). When a race driver is injured the reserve steps in. You
          can also change the line-up on each race weekend.
        </p>
        <Lineup c={c} lineup={lineup} onChange={(ids) => setCareer(C.setLineup(c, ids))} locked={locked} />
      </section>
      <div className="grid-3">
        {mine.map((d) => (
          <section key={d.id} className="card driver-card">
            <div className="dc-head">
              <Helmet id={d.id} color={c.team.color} color2={c.team.color2} size={58} />
              <div>
                <div className="dc-name">
                  {d.name} <span className="flag">{d.flag}</span> <span className="car-no">#{carNumber(d.id)}</span>
                </div>
                <div className="muted small">
                  Age {d.age} · {potentialText(d)} · rating {C.driverRating(d)}
                </div>
                <Traits traits={d.traits} />
                {d.injury && <div className="warn">🚑 Injured ({d.injury.what}): out for {d.injury.races} more race{d.injury.races > 1 ? 's' : ''}</div>}
              </div>
            </div>
            <DriverStats d={d} />
            <div className="muted small">
              {money(d.salary)} a season · contract: {d.contract} season{d.contract === 1 ? '' : 's'}
            </div>
          </section>
        ))}
      </div>
      <section className="card">
        <h3>Driver market</h3>
        <p className="muted small">Sign a free agent to replace one of your drivers. You pay a signing fee now (a quarter of a season’s salary); their salary is paid race by race.</p>
        <table className="tbl">
          <thead>
            <tr>
              <th>Driver</th>
              <th>Age</th>
              <th>Pace</th>
              <th>Racecraft</th>
              <th>Consistency</th>
              <th>Outlook</th>
              <th>Traits</th>
              <th>Salary / season</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {market.map((d) => {
              const salary = C.askingSalary(d, c.series)
              const fee = Math.round(salary * 0.25)
              return (
                <tr key={d.id}>
                  <td className="who">
                    <Helmet id={d.id} color="#64748b" color2="#e2e8f0" size={26} />
                    <span className="flag">{d.flag}</span> {d.name}
                  </td>
                  <td className="num">{d.age}</td>
                  <td className="num">{d.pace}</td>
                  <td className="num">{d.racecraft}</td>
                  <td className="num">{d.consistency}</td>
                  <td className="muted small">{potentialText(d)}</td>
                  <td>
                    <Traits traits={d.traits} short />
                  </td>
                  <td className="num">{money(salary)}</td>
                  <td className="right">
                    {signing === d.id ? (
                      <span className="sign-pick">
                        Replace:
                        {mine.map((m) => (
                          <button
                            key={m.id}
                            className="btn small primary"
                            onClick={() => {
                              setCareer(C.signDriver(c, d.id, m.id, 2))
                              setSigning(null)
                            }}
                          >
                            {m.name.split(' ').at(-1)}
                          </button>
                        ))}
                        <button className="btn small" onClick={() => setSigning(null)}>
                          ✕
                        </button>
                      </span>
                    ) : (
                      <button className="btn small" disabled={locked || c.team.budget < fee} onClick={() => setSigning(d.id)} title={`Signing fee ${money(fee)}`}>
                        Sign ({money(fee)})
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}

// ---------------- Car ----------------
const pct = (x) => `${Math.round(x * 100)}%`
function Car({ c, setCareer }) {
  const field = c.teams
  const stat = (part) => {
    const vals = field.map((t) => t.car[part])
    return { best: Math.max(...vals), avg: vals.reduce((a, b) => a + b, 0) / vals.length }
  }
  const open = c.phase === 'season'
  const raced = playerCarNow(c)
  return (
    <div className="stack">
      <div className="grid-2">
        <section className="card">
          <h3>Your car</h3>
          <Showroom color={c.team.color} color2={c.team.color2} number={carNumber(c.team.drivers[0])} height={220} zoom={1.1} />
          <p className="muted small">
            What it races with this weekend (worn parts included): power {raced.power.toFixed(1)} · aero {raced.aero.toFixed(1)} · handling {raced.handling.toFixed(1)} · reliability{' '}
            {raced.reliability.toFixed(1)}
          </p>
        </section>
        <WornParts c={c} setCareer={setCareer} />
      </div>

      <section className="card">
        <h3>R&amp;D projects</h3>
        <p className="muted small">
          Start one project per part. A quick fix is small and safe; a major redesign gives the most for the money but takes three races and can disappoint. Your car designer
          improves the odds, and running the parts at a test day (prototype parts) halves the risk. The thin marks show the field’s average and the best car.
        </p>
        <div className="parts">
          {Object.entries(C.PARTS).map(([part, label]) => {
            const v = c.team.car[part]
            const s = stat(part)
            const proj = c.team.rnd.find((p) => p.part === part)
            return (
              <div key={part} className="part">
                <div className="part-head">
                  <b>{label}</b>
                  <span className="num">{v.toFixed(1)}</span>
                </div>
                <Bar
                  value={v}
                  color={v >= s.best ? '#22c55e' : v >= s.avg ? '#eab308' : '#f97316'}
                  marks={[
                    { label: 'Field average', value: s.avg },
                    { label: 'Best', value: s.best },
                  ]}
                />
                {proj ? <ProjectProgress c={c} p={proj} setCareer={setCareer} /> : (
                  <div className="rnd-picks">
                    {Object.entries(C.PROJECTS).map(([size, P]) => {
                      const cost = C.projectCost(c, part, size)
                      const odds = C.projectOdds(c, size)
                      return (
                        <button
                          key={size}
                          className={`rnd-pick ${size}`}
                          disabled={!open || c.team.budget < cost}
                          onClick={() => setCareer(C.startProject(c, part, size))}
                          title={`${P.what} Risk of disappointing: ${pct(odds.fail)}. Chance of beating expectations: ${pct(odds.great)}.`}
                        >
                          <b>{P.name}</b>
                          <span>+{C.projectGain(c, part, size)} · {P.races} race{P.races > 1 ? 's' : ''}</span>
                          <span className="muted">{money(cost)} · risk {pct(odds.fail)}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {!open && <p className="muted small">R&amp;D projects can be started once the season is under way.</p>}
        {c.team.rndLog?.length > 0 && (
          <div className="rnd-log">
            <div className="field-label">Recent results</div>
            {c.team.rndLog.slice(0, 5).map((l, i) => (
              <div key={i} className={`rnd-log-line ${l.outcome}`}>
                <span className="muted small">S{l.season} R{l.round + 1}</span> {C.PROJECTS[l.size].name}, {C.PARTS[l.part].toLowerCase()}: <b>+{l.gain}</b>{' '}
                <span className="muted small">(expected +{l.expected}){l.outcome === 'great' ? ' · better than hoped' : l.outcome === 'fail' ? ' · disappointing' : ''}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <Compare c={c} />
      <History c={c} />
    </div>
  )
}
const playerCarNow = (c) => C.playerCar(c)

function ProjectProgress({ c, p, setCareer }) {
  const P = C.PROJECTS[p.size]
  const done = Math.max(0, Math.min(P.races, c.round - p.start))
  const odds = C.projectOdds(c, p.size, p.tested)
  const arrives = p.ready >= c.calendar.length ? 'over the winter' : `for round ${p.ready + 1}`
  return (
    <div className="rnd-active">
      <div className="rnd-active-head">
        <b>{P.name}</b> <span className="muted small">about +{p.gain}, {arrives}</span>
        {p.tested && <span className="rnd-badge" title="Run at a test day: half the risk">tested</span>}
      </div>
      <i className="tl-bar">
        <em style={{ width: `${((done + 0.15) / (P.races + 0.15)) * 100}%`, background: '#38bdf8' }} />
      </i>
      <div className="part-foot">
        <span className="muted small">{p.sure ? 'Ordered before R&D projects existed: no risk' : `risk ${pct(odds.fail)} · better than hoped ${pct(odds.great)}`}</span>
        {!p.sure && (
          <button className="btn small" onClick={() => setCareer(C.cancelProject(c, p.id))} title="Stop it: you get half the money back">
            Stop ({money(Math.round(p.cost / 2))} back)
          </button>
        )}
      </div>
    </div>
  )
}

function WornParts({ c, setCareer }) {
  return (
    <section className="card">
      <h3>Engine &amp; gearbox</h3>
      <p className="muted small">
        They wear out with every race (and test day). Past their life they cost power and make breakdowns much more likely. Fit new ones when you choose: they cost money.
        Every season starts with fresh ones.
      </p>
      {Object.entries(C.WEAR_PARTS).map(([k, def]) => {
        const p = c.team.parts?.[k] ?? { wear: 0, fitted: 0 }
        const life = C.partLife(p)
        const races = Math.max(0, (1 - p.wear) * def.life)
        const cost = C.partCost(c, k)
        return (
          <div key={k} className="wear-part">
            <div className="part-head">
              <b>{def.name}</b>
              <span className={`num ${life <= 0 ? 'neg' : ''}`}>{life > 0 ? `${pct(life)} life · about ${races.toFixed(1)} races left` : `${pct(p.wear - 1)} past its life`}</span>
            </div>
            <Bar value={life * 100} color={life > 0.45 ? '#22c55e' : life > 0.15 ? '#eab308' : '#ef4444'} />
            <div className="part-foot">
              <span className="muted small">{p.wear > 0.6 ? 'Worn: losing performance and reliability.' : def.what}</span>
              <button className="btn small primary" disabled={c.team.budget < cost || p.wear < 0.05 || c.phase === 'gameover'} onClick={() => setCareer(C.fitNewPart(c, k))}>
                Fit new ({money(cost)})
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}

// every team's car, part by part (sorted by how good it is at the next circuit)
function Compare({ c }) {
  const track = C.nextTrack(c)
  const rows = C.allTeams(c)
    .map((t) => ({ t, car: t.id === 'player' ? C.playerCar(c) : t.car }))
    .map((r) => ({ ...r, score: track ? carScore(r.car, track) : (r.car.power + r.car.aero + r.car.handling) / 3 }))
    .sort((a, b) => b.score - a.score)
  const parts = Object.entries(C.PARTS)
  const best = Object.fromEntries(parts.map(([p]) => [p, Math.max(...rows.map((r) => r.car[p]))]))
  return (
    <section className="card">
      <h3>Compare: every car</h3>
      <p className="muted small">{track ? `Sorted by how well each car suits the next race, ${track.name}.` : 'Sorted by overall performance.'} Your car includes worn parts.</p>
      <table className="tbl compare">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            {parts.map(([p, label]) => (
              <th key={p}>{label}</th>
            ))}
            <th>{track ? 'Next race' : 'Overall'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.t.id} className={r.t.id === 'player' ? 'mine' : ''}>
              <td className="pos">{i + 1}</td>
              <td>
                <span className="chip" style={{ background: r.t.color }} />
                {r.t.name}
              </td>
              {parts.map(([p]) => (
                <td key={p} className="cmp-cell">
                  <Bar value={r.car[p]} color={r.car[p] >= best[p] - 0.05 ? '#22c55e' : r.t.id === 'player' ? 'var(--c)' : '#64748b'} />
                  <span className="num">{r.car[p].toFixed(1)}</span>
                </td>
              ))}
              <td className="num">
                <b>{r.score.toFixed(1)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// how your car has moved against the field this season (a line chart)
function History({ c }) {
  const [part, setPart] = useState('overall')
  const pts = (c.carHistory ?? []).filter((h) => h.season === c.season)
  const val = (o) => (part === 'overall' ? (o.power + o.aero + o.handling) / 3 : o[part])
  const series = [
    ['best', 'Best', '#94a3b8'],
    ['avg', 'Field average', '#64748b'],
    ['you', 'You', c.team.color],
  ]
  const W = 640
  const H = 200
  const pad = { l: 34, r: 12, t: 12, b: 26 }
  const all = pts.flatMap((h) => series.map(([k]) => val(h[k])))
  const lo = Math.floor((Math.min(...all, 100) - 2) / 5) * 5
  const hi = Math.ceil((Math.max(...all, 0) + 2) / 5) * 5
  const n = Math.max(1, pts.length - 1)
  const x = (i) => pad.l + (i / n) * (W - pad.l - pad.r)
  const y = (v) => pad.t + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - pad.t - pad.b)
  const ticks = []
  for (let v = lo; v <= hi; v += Math.max(5, Math.round((hi - lo) / 4 / 5) * 5)) ticks.push(v)
  return (
    <section className="card">
      <h3>This season’s development</h3>
      <div className="seg">
        {[['overall', 'Overall'], ...Object.entries(C.PARTS)].map(([k, l]) => (
          <button key={k} className={`seg-btn small${part === k ? ' on' : ''}`} onClick={() => setPart(k)}>
            {l}
          </button>
        ))}
      </div>
      {pts.length < 2 ? (
        <p className="muted small">The chart fills in as the season goes on (a point after every race).</p>
      ) : (
        <svg className="history-chart" viewBox={`0 0 ${W} ${H}`} width="100%">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid-line" />
              <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" className="axis-text">
                {v}
              </text>
            </g>
          ))}
          {pts.map((h, i) => (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="axis-text">
              {h.round === 0 ? 'Start' : `R${h.round}`}
            </text>
          ))}
          {series.map(([k, , color]) => (
            <polyline key={k} fill="none" stroke={color} strokeWidth={k === 'you' ? 3 : 1.6} strokeDasharray={k === 'best' ? '5 4' : undefined} points={pts.map((h, i) => `${x(i)},${y(val(h[k]))}`).join(' ')} />
          ))}
          {pts.map((h, i) => (
            <circle key={i} cx={x(i)} cy={y(val(h.you))} r={3.5} fill={c.team.color}>
              <title>{`${h.round === 0 ? 'Start' : `After round ${h.round}`}: you ${val(h.you).toFixed(1)}, average ${val(h.avg).toFixed(1)}, best ${val(h.best).toFixed(1)}`}</title>
            </circle>
          ))}
        </svg>
      )}
      <div className="chart-legend">
        {series.map(([k, label, color]) => (
          <span key={k}>
            <i style={{ background: color }} /> {label}
          </span>
        ))}
      </div>
    </section>
  )
}

// ---------------- Test day ----------------
function TestDayTab({ c, onTestDay }) {
  const next = C.nextTrack(c)
  const [trackId, setTrackId] = useState(next?.id ?? SEASON_TRACKS[0].id)
  const track = trackOf(trackId)
  const cost = C.testDayCost(c)
  const done = c.lastTest?.season === c.season && c.lastTest?.round === c.round
  const why = c.phase !== 'season' ? 'Test days can be booked during the season.' : done ? 'You’ve had your test day before this race: one between two races.' : c.team.budget < cost ? 'Not enough money.' : null
  const known = Object.entries(c.testDays ?? {}).filter(([, t]) => t.season === c.season)
  const rounds = new Set(c.calendar.filter((r) => !r.done).map((r) => r.trackId))
  return (
    <div className="grid-2">
      <section className="card">
        <h3>Book a test day</h3>
        <p>
          Hire any circuit for a private day: just your two cars on track. Try different wing and suspension settings and see the lap times, run the R&amp;D parts still being built
          (prototype parts) to make them safer, and learn what set-up the circuit wants for when you race there this season.
        </p>
        <label className="field">
          <span>Circuit</span>
          <select value={trackId} onChange={(e) => setTrackId(e.target.value)}>
            {SEASON_TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.flag} {t.name}
                {t.id === next?.id ? ' (next race)' : rounds.has(t.id) ? ' (on this season’s calendar)' : ''}
              </option>
            ))}
          </select>
        </label>
        {track && <TrackCard track={track} c={c} />}
        <p className="muted small">
          Costs {money(cost)}. It also puts about a quarter of a race on the engine and gearbox. One test day between two races.
          {!rounds.has(trackId) && ' This circuit isn’t on your calendar this season: the set-up you find won’t be used in a race (but prototype parts still get tested).'}
        </p>
        {why && <p className="warn">{why}</p>}
        <div className="wk-foot">
          <button className="btn primary big" disabled={!!why} onClick={() => onTestDay(trackId)}>
            Go testing →
          </button>
        </div>
      </section>
      <section className="card">
        <h3>What you know this season</h3>
        {known.length === 0 ? (
          <p className="muted small">No test days yet this season.</p>
        ) : (
          <table className="tbl compact">
            <tbody>
              {known.map(([id, t]) => (
                <tr key={id}>
                  <td>
                    {trackOf(id)?.flag} {trackOf(id)?.name}
                  </td>
                  <td className="num">{t.laps} laps</td>
                  <td className="num">{t.knowledge}% set-up data</td>
                  <td className="muted small">{t.best ? `wing ${t.best.wing} · susp ${t.best.susp}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted small">At a race weekend this adds to what set-up work in practice finds. With full data your engineer knows the exact best set-up.</p>
      </section>
    </div>
  )
}

// ---------------- Staff ----------------
function Staff({ c, setCareer }) {
  return (
    <section className="card">
      <h3>Staff</h3>
      <p className="muted small">Better staff cost more each race, but they make everything else better.</p>
      <div className="staff">
        {Object.entries(C.STAFF).map(([role, s]) => {
          const lvl = c.team.staff[role]
          const cost = C.staffHireCost(c, lvl + 1)
          return (
            <div key={role} className="staff-row">
              <div>
                <b>{s.name}</b>
                <div className="muted small">{s.what}</div>
              </div>
              <Stars n={lvl} max={C.MAX_STAFF} />
              {lvl < C.MAX_STAFF ? (
                <button className="btn small primary" disabled={c.team.budget < cost || c.phase === 'gameover'} onClick={() => setCareer(C.upgradeStaff(c, role))}>
                  Hire level {lvl + 1} ({money(cost)})
                </button>
              ) : (
                <span className="muted small">The best there is</span>
              )}
            </div>
          )
        })}
      </div>
      <p className="muted small">
        Pit stop time: <b>{C.pitTimeOf(c)}s</b> · car reliability on race day: <b>{C.playerCar(c).reliability}</b>
      </p>
    </section>
  )
}

// ---------------- Standings ----------------
function Standings({ c }) {
  const teams = C.teamTable(c)
  const drivers = C.driverTable(c)
  return (
    <div className="grid-2">
      <section className="card">
        <h3>Teams</h3>
        <table className="tbl">
          <thead>
            <tr>
              <th />
              <th>Team</th>
              <th>Wins</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((r, i) => (
              <tr key={r.team.id} className={r.team.id === 'player' ? 'mine' : ''}>
                <td className="pos">{i + 1}</td>
                <td>
                  <span className="chip" style={{ background: r.team.color }} />
                  {r.team.name}
                </td>
                <td className="num">{r.wins}</td>
                <td className="num">
                  <b>{r.points}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h3>Drivers</h3>
        <table className="tbl">
          <thead>
            <tr>
              <th />
              <th>Driver</th>
              <th>Team</th>
              <th>Wins</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((r, i) => {
              const t = C.teamById(c, r.driver.teamId)
              return (
                <tr key={r.driver.id} className={r.driver.teamId === 'player' ? 'mine' : ''}>
                  <td className="pos">{i + 1}</td>
                  <td className="who">
                    <Helmet id={r.driver.id} color={t?.color} color2={t?.color2} size={24} />
                    <span className="flag">{r.driver.flag}</span> {r.driver.name}
                  </td>
                  <td>
                    <span className="chip" style={{ background: t?.color }} />
                    {t?.short}
                  </td>
                  <td className="num">{r.wins}</td>
                  <td className="num">
                    <b>{r.points}</b>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
      {c.history.length > 0 && (
        <section className="card">
          <h3>Your history</h3>
          <table className="tbl">
            <tbody>
              {c.history.map((h) => (
                <tr key={h.season}>
                  <td>
                    {h.year} · Season {h.season}
                  </td>
                  <td>{SERIES[h.series].name}</td>
                  <td className="num">P{h.pos}</td>
                  <td className="num">{h.points} pts</td>
                  <td className="num">{h.wins} wins</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

// ---------------- Calendar ----------------
function Calendar({ c }) {
  return (
    <section className="card">
      <h3>
        {c.year} {SERIES[c.series].name} calendar
      </h3>
      <div className="calendar">
        {c.calendar.map((r, i) => {
          const t = trackOf(r.trackId)
          const w = r.winner && c.drivers[r.winner]
          return (
            <div key={i} className={`cal-round${r.done ? ' done' : ''}${i === c.round && c.phase === 'season' ? ' next' : ''}`}>
              <div className="cal-no">R{i + 1}</div>
              <TrackShape track={t} size={64} />
              <div>
                <b>{t.name}</b>
                <div className="muted small">
                  {t.flag} {t.country}
                </div>
                {w && <div className="small">🏆 {w.name}</div>}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---------------- Modals ----------------
function Sponsors({ c, setCareer }) {
  const [title, setTitle] = useState(null)
  const [minor, setMinor] = useState(null)
  const Offer = ({ s, on, pick }) => (
    <button className={`offer${on ? ' on' : ''}`} onClick={pick}>
      <b>{s.name}</b>
      <span className="offer-pay">{money(s.perRace)} / race</span>
      <span className="muted small">
        Bonus {money(s.bonus)}: {s.goalText.toLowerCase()}
      </span>
    </button>
  )
  return (
    <div className="modal-back">
      <div className="modal wide">
        <h2>
          Season {c.season}: sign your sponsors
        </h2>
        <p className="muted">
          {SERIES[c.series].name}, {c.calendar.length} races. Pick one title sponsor and one partner. Safer deals pay more each race; riskier ones pay big
          bonuses when you hit their target.
        </p>
        <h4>Title sponsor</h4>
        <div className="offers">
          {c.offers.title.map((s) => (
            <Offer key={s.id} s={s} on={title === s.id} pick={() => setTitle(s.id)} />
          ))}
        </div>
        <h4>Partner</h4>
        <div className="offers">
          {c.offers.minor.map((s) => (
            <Offer key={s.id} s={s} on={minor === s.id} pick={() => setMinor(s.id)} />
          ))}
        </div>
        <div className="modal-foot">
          <button className="btn primary big" disabled={!title || !minor} onClick={() => setCareer(C.pickSponsors(c, title, minor))}>
            Sign them and start the season
          </button>
        </div>
      </div>
    </div>
  )
}

function SeasonEnd({ c, setCareer }) {
  const e = c.seasonEnd
  const next = c.tiers[c.tierIndex + 1]
  return (
    <div className="modal-back">
      <div className="modal">
        {e.champion ? <div className="trophy">🏆</div> : null}
        <h2>{e.champion ? 'World champions!' : `Season over: P${e.pos}`}</h2>
        <p>
          You finished <b>P{e.pos}</b> in the {SERIES[c.series].name} teams’ championship and take <b>{money(e.prize)}</b> in prize money.
        </p>
        {e.champion && <p>You took a team from {SERIES[c.tiers[0]].name} all the way to the top. Keep going and defend the title?</p>}
        {e.canPromote ? (
          <>
            <p>
              A top-3 finish: you can step up to <b style={{ color: SERIES[next].color }}>{SERIES[next].name}</b>. It’s faster, richer and harder: your car
              starts again near the back of a new field.
            </p>
            <div className="modal-foot">
              <button className="btn" onClick={() => setCareer(C.nextSeason(c, false))}>
                Stay another season
              </button>
              <button className="btn primary big" onClick={() => setCareer(C.nextSeason(c, true))}>
                Move up to {SERIES[next].name}
              </button>
            </div>
          </>
        ) : (
          <>
            {!e.champion && c.tierIndex < c.tiers.length - 1 && <p className="muted">You need a top-3 finish to move up. Next season, then.</p>}
            <div className="modal-foot">
              <button className="btn primary big" onClick={() => setCareer(C.nextSeason(c, false))}>
                Start season {c.season + 1}
              </button>
            </div>
          </>
        )}
        <p className="muted small">{CAREERS[c.length].name} career · season {c.season}</p>
      </div>
    </div>
  )
}

function GameOver({ c, onQuit }) {
  return (
    <div className="modal-back">
      <div className="modal">
        <h2>Out of money</h2>
        <p>
          {c.team.name} ran out of money ({money(c.team.budget)}) and the backers have pulled out. The team closes its doors after {c.season} season
          {c.season === 1 ? '' : 's'}.
        </p>
        <div className="modal-foot">
          <button className="btn primary big" onClick={onQuit}>
            Back to the title screen
          </button>
        </div>
      </div>
    </div>
  )
}
