import { weatherIcon } from '../game/weather.js'

const rainIcon = (pct) => (pct >= 65 ? '🌧' : pct >= 35 ? '🌦' : pct >= 15 ? '⛅' : '☀')

// the weekend forecast: chance of rain for practice, qualifying and the race
export function Forecast({ weather, compact = false }) {
  if (!weather) return null
  const f = weather.forecast
  const rows = [
    ['Practice', f.practice],
    ['Qualifying', f.quali],
    ['Race', f.race],
  ]
  return (
    <div className={`forecast${compact ? ' compact' : ''}`}>
      {rows.map(([label, pct]) => (
        <div key={label} className="fc-day">
          <span className="fc-icon">{rainIcon(pct)}</span>
          <span className="fc-label">{label}</span>
          <b>{pct}%</b>
          <span className="muted small">rain</span>
        </div>
      ))}
      {!compact && <p className="muted small fc-note">{f.when ? `Forecasters expect ${f.when}.` : f.race >= 15 ? 'A chance of a shower.' : 'Dry and settled.'} Forecasts can be wrong.</p>}
    </div>
  )
}

// what it's doing now (for the live race screen)
export function WeatherNow({ rain, wet }) {
  const word = wet >= 0.85 ? 'Soaked' : wet >= 0.5 ? 'Wet' : wet >= 0.25 ? 'Damp' : wet >= 0.08 ? 'Drying' : 'Dry'
  return (
    <div className={`weather-now${wet >= 0.25 ? ' wet' : ''}`} title={`Rain ${Math.round(rain * 100)}% · track ${Math.round(wet * 100)}% wet`}>
      <span>{weatherIcon(rain)}</span>
      <b>{word}</b>
      <i className="wet-bar">
        <em style={{ width: `${Math.round(wet * 100)}%` }} />
      </i>
    </div>
  )
}
