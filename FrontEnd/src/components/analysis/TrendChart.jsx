import { useState } from "react";

// Plain SVG line chart (no chart library). One line, 12 months (Apr -> Mar).
// points: [{ label: "Apr", value: 3 }, ...]
const W = 720;
const H = 280;
const PAD = { top: 24, right: 24, bottom: 36, left: 44 };

function niceMax(max) {
  if (max <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  return Math.ceil(max / step) * step;
}

function TrendChart({ points, unit = "trainings" }) {
  const [hover, setHover] = useState(null);

  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - (v / max) * innerH;

  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((max / 4) * i * 100) / 100);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const active = hover === null ? null : points[hover];

  return (
    <div className="relative text-brand-600">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Monthly ${unit}: ${points.map((p) => `${p.label} ${p.value}`).join(", ")}`}
        onMouseLeave={() => setHover(null)}
      >
        {/* grid + y labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-slate-200" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-400" fontSize="11">
              {t}
            </text>
          </g>
        ))}

        {/* x labels */}
        {points.map((p, i) => (
          <text key={p.key || p.label} x={x(i)} y={H - 12} textAnchor="middle" className="fill-slate-500" fontSize="12">
            {p.label}
          </text>
        ))}

        <path d={area} fill="currentColor" opacity="0.08" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {points.map((p, i) => (
          <g key={p.key || p.label}>
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} fill="white" stroke="currentColor" strokeWidth="2.5" />
            {/* wide invisible target so hover/tap is easy */}
            <rect
              x={x(i) - innerW / points.length / 2}
              y={PAD.top}
              width={innerW / points.length}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onClick={() => setHover(i)}
            />
          </g>
        ))}
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            top: `${(Math.max(y(active.value) - 52, 0) / H) * 100}%`,
          }}
        >
          {active.fullLabel || active.label}: <b>{active.value}</b> {unit}
        </div>
      )}
    </div>
  );
}

export default TrendChart;
