import { useState } from 'react'
// Gráficos SVG sem bibliotecas externas. Visual escuro, com grade e rótulos.
export function AreaChart({ values, labels, format = v => v, height = 220, tipLabels }) {
  const [hover, setHover] = useState(null)
  const W = 640, H = height, PL = 56, PR = 16, PT = 16, PB = 30
  const max = Math.max(1, ...values) * 1.1
  const xs = values.map((_, i) => PL + (i / Math.max(1, values.length - 1)) * (W - PL - PR))
  const ys = values.map(v => PT + (1 - v / max) * (H - PT - PB))
  const line = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' ')
  const area = `${line} L${xs[xs.length - 1].toFixed(1)} ${H - PB} L${xs[0].toFixed(1)} ${H - PB} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => max * t)
  const last = values.length - 1
  const idxDoCursor = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    let best = 0, dist = Infinity
    xs.forEach((px, i) => { const d = Math.abs(px - x); if (d < dist) { dist = d; best = i } })
    setHover(best)
  }
  const h = hover
  return (
    <div className="an-chart" onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="an-svg" role="img" aria-label="Gráfico de linha"
        onPointerMove={idxDoCursor} onPointerDown={idxDoCursor}>
        <defs>
          <linearGradient id="anArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3b82f6" stopOpacity=".45" />
            <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => {
          const y = PT + (1 - t / max) * (H - PT - PB)
          return (
            <g key={i}>
              <line x1={PL} x2={W - PR} y1={y} y2={y} className="an-grid" />
              <text x={PL - 8} y={y + 4} textAnchor="end" className="an-tick">{format(t)}</text>
            </g>
          )
        })}
        <path d={area} fill="url(#anArea)" />
        <path d={line} fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {h != null && <line x1={xs[h]} x2={xs[h]} y1={PT} y2={H - PB} className="an-cursor" />}
        {xs.map((x, i) => (
          <circle key={i} cx={x} cy={ys[i]} r={h === i ? 7 : i === last ? 5 : 3}
            className={h === i ? 'an-dot-hover' : i === last ? 'an-dot-last' : 'an-dot'} />
        ))}
        {labels.map((l, i) => (
          <text key={i} x={xs[i]} y={H - 8} textAnchor="middle" className="an-tick">{l}</text>
        ))}
      </svg>
      {h != null && (
        <div className="an-tip" style={{ left: `${Math.min(88, Math.max(12, (xs[h] / W) * 100))}%`, top: `${Math.max(4, (ys[h] / H) * 100 - 6)}%` }} role="status">
          <b>{(tipLabels && tipLabels[h]) || labels[h]}</b>
          <span>{format(values[h])}</span>
        </div>
      )}
    </div>
  )
}

export function Donut({ slices, total, label }) {
  const sum = slices.reduce((s, x) => s + x.value, 0) || 1
  const R = 58, C = 2 * Math.PI * R
  let acc = 0
  return (
    <div className="an-donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={label}>
        <circle cx="80" cy="80" r={R} fill="none" stroke="#1b3442" strokeWidth="18" />
        {slices.map((s, i) => {
          const len = (s.value / sum) * C
          const el = <circle key={i} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeWidth="18"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)" />
          acc += len
          return el
        })}
        <text x="80" y="76" textAnchor="middle" className="an-donut-n">{total}</text>
        <text x="80" y="96" textAnchor="middle" className="an-donut-l">{label}</text>
      </svg>
      <ul className="an-legend">
        {slices.map((s, i) => (
          <li key={i}><i style={{ background: s.color }} />{s.label}<b>{s.value}</b></li>
        ))}
      </ul>
    </div>
  )
}

export function HBars({ rows, format = v => v }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return (
    <ul className="an-hbars">
      {rows.map((r, i) => (
        <li key={i}>
          <div><span>{r.label}</span><b>{format(r.value)}</b></div>
          <div className="an-bar"><i style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}
