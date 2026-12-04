import { WING_LABEL, SUSP_LABEL, setupFeedback } from '../game/setup.js'

// wing and suspension sliders, with what the race engineer says about them
//   knowledge: what the team knows about this circuit (0..100): the more, the better the advice
//   compact: the small version for the pit wall during practice / a test day
export default function SetupPanel({ setup, onChange, track, knowledge = 0, compact = false, pending = false }) {
  const tips = setupFeedback(setup, track, knowledge)
  const row = (key, label, left, right, text) => (
    <div className={`setup-row${compact ? ' compact' : ''}`}>
      <span className="setup-label">{label}</span>
      {compact ? (
        <span className="setup-steps">
          <button className="seg-btn small" onClick={() => onChange({ ...setup, [key]: Math.max(0, setup[key] - 5) })} title={left}>
            −
          </button>
          <b>{setup[key]}</b>
          <button className="seg-btn small" onClick={() => onChange({ ...setup, [key]: Math.min(100, setup[key] + 5) })} title={right}>
            +
          </button>
        </span>
      ) : (
        <>
          <span className="setup-end muted small">{left}</span>
          <input type="range" min={0} max={100} step={5} value={setup[key]} onChange={(e) => onChange({ ...setup, [key]: Number(e.target.value) })} />
          <span className="setup-end muted small">{right}</span>
          <b className="setup-val">{setup[key]}</b>
        </>
      )}
      <span className="setup-text muted small">{text(setup[key])}</span>
    </div>
  )
  return (
    <div className="setup-panel">
      {row('wing', 'Wing', 'Low drag', 'Downforce', WING_LABEL)}
      {row('susp', 'Suspension', 'Soft', 'Stiff', SUSP_LABEL)}
      <div className="setup-tips">
        <span className="muted small">Engineer ({Math.round(knowledge)}% data):</span>
        {tips.every((t) => t.level === 'none') ? (
          <span className="setup-tip none">No data yet: run the car to find out</span>
        ) : (
          tips.map((t) => (
            <span key={t.key} className={`setup-tip ${t.level}`}>
              {t.text}
            </span>
          ))
        )}
      </div>
      {pending && <div className="pw-small boxing">New set-up: fitted at the next pit stop</div>}
    </div>
  )
}
