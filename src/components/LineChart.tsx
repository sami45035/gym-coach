import { useState } from 'react';
import { formatDate } from '../lib/format';

export interface Point {
  date: string;
  value: number;
  /** Shown in the tooltip under the value, e.g. "15×12 ×2". */
  detail?: string;
}

interface Props {
  points: Point[];
  /** Unit after numbers, e.g. "kg" or "reps". */
  unit: string;
  label: string;
}

const W = 340;
const H = 180;
const PAD = { top: 16, right: 44, bottom: 24, left: 34 };

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(+v.toFixed(2));
  if (ticks[ticks.length - 1] < max) ticks.push(+(ticks[ticks.length - 1] + step).toFixed(2));
  return ticks;
}

/** One series over time: 2px line, ≥8px markers, hairline grid, value at the end, tap/hover tooltip. */
export function LineChart({ points, unit, label }: Props) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;

  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo)) * ih;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const last = points.length - 1;
  const shown = active ?? null;

  return (
    <figure className="chart">
      <figcaption className="small muted">{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${points.map((p) => `${formatDate(p.date)} ${p.value} ${unit}`).join(', ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        <text className="axis" x={x(0)} y={H - 6} textAnchor={points.length === 1 ? 'middle' : 'start'}>{formatDate(points[0].date).replace(/^\w+ /, '')}</text>
        {points.length > 1 && <text className="axis" x={x(last)} y={H - 6} textAnchor="end">{formatDate(points[last].date).replace(/^\w+ /, '')}</text>}

        <path className="series" d={path} />
        {points.map((p, i) => (
          <g key={i}>
            <circle className="marker" cx={x(i)} cy={y(p.value)} r={4.5} />
            {/* Hit target bigger than the mark. */}
            <rect
              className="hit"
              x={x(i) - Math.max(10, iw / points.length / 2)}
              y={PAD.top}
              width={Math.max(20, iw / points.length)}
              height={ih}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              // A tap fires mouseenter then click: only ever set, never toggle, or the tap cancels itself.
              onClick={() => setActive(i)}
            />
          </g>
        ))}
        <text className="end-label" x={x(last) + 8} y={y(points[last].value) + 4}>{points[last].value}</text>

        {shown !== null && (
          <g pointerEvents="none">
            <line className="crosshair" x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={PAD.top + ih} />
            <circle className="marker active" cx={x(shown)} cy={y(points[shown].value)} r={6} />
          </g>
        )}
      </svg>
      <div className="chart-tip small" aria-live="polite">
        {shown !== null ? (
          <><b>{points[shown].value} {unit}</b> · {formatDate(points[shown].date)}{points[shown].detail ? ` · ${points[shown].detail}` : ''}</>
        ) : (
          <span className="muted">Tap a point for details</span>
        )}
      </div>
    </figure>
  );
}
