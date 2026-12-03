import { useState } from 'react'
import * as C from '../game/career.js'
import { SERIES, CAREERS } from '../game/series.js'
import { TRACKS } from '../game/tracks.js'
import Showroom from '../components/Showroom.jsx'
import Helmet from '../components/Helmet.jsx'
import Traits from '../components/Traits.jsx'
import { carNumber } from '../components/scene/car.js'

const TABS = [
  ['overview', 'Overview'],
  ['drivers', 'Drivers'],
  ['car', 'Car'],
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
export default function HQ({ career: c, setCareer, onRace, onQuit }) {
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
          <TrackCard track={track} c={c} />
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
        <div className="tc-name">{track.name}</div>
        <div className="muted small">
          {track.flag} {track.country} · {(track.length / 1000).toFixed(1)} km · {laps ?? series.laps} laps
        </div>
        <dl className="tc-facts">
          <dt>Overtaking</dt>
          <dd>{rate(track.overtaking)}</dd>
          <dt>Tyre wear</dt>
          <dd>{track.wear > 1.1 ? 'High' : track.wear < 0.95 ? 'Low' : 'Medium'}</dd>
          <dt>Suits</dt>
          <dd>{track.power > 0.55 ? 'Power' : track.power < 0.45 ? 'Aero & handling' : 'Balanced cars'}</dd>
        </dl>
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
  const market = c.market.map((id) => c.drivers[id]).sort((a, b) => C.driverRating(b) - C.driverRating(a))
  const locked = c.phase === 'seasonEnd' || c.phase === 'gameover'
  return (
    <div className="stack">
      <div className="grid-2">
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
function Car({ c, setCareer }) {
  const field = c.teams
  const stat = (part) => {
    const vals = field.map((t) => t.car[part])
    return { best: Math.max(...vals), avg: vals.reduce((a, b) => a + b, 0) / vals.length }
  }
  return (
    <div className="stack">
      <section className="card">
        <h3>Your car</h3>
        <Showroom color={c.team.color} color2={c.team.color2} number={carNumber(c.team.drivers[0])} height={260} zoom={1.1} />
        <p className="muted small">
          Order upgrades between races. They take a race to build, then they’re on the car. Each part gets harder (and dearer) to improve the better it is.
          The thin marks show the field’s average and the best car.
        </p>
        <div className="parts">
          {Object.entries(C.PARTS).map(([part, label]) => {
            const v = c.team.car[part]
            const s = stat(part)
            const pending = c.team.upgrades.find((u) => u.part === part)
            const cost = C.upgradeCost(c, part)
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
                <div className="part-foot">
                  {pending ? (
                    <span className="pending">
                      +{pending.gain} arriving after round {Math.min(pending.ready, c.calendar.length)}
                    </span>
                  ) : (
                    <>
                      <span className="muted small">
                        +{C.upgradeGain(c, part)} for {money(cost)}
                      </span>
                      <button className="btn small primary" disabled={c.team.budget < cost || c.phase !== 'season'} onClick={() => setCareer(C.buyUpgrade(c, part))}>
                        Upgrade
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {c.phase !== 'season' && <p className="muted small">Upgrades can be ordered once the season starts.</p>}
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
