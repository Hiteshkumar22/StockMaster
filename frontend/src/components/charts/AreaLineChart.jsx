import { useState } from 'react';

/**
 * Clean interactive SVG Line/Area chart for value and trend reporting.
 */
export function AreaLineChart({
  data = [],
  labelKey = 'label',
  valueKey = 'value',
  color = '#1d4ed8',
  height = 210,
  formatValue = (v) => String(v),
}) {
  const [hovered, setHovered] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
        No trend data available.
      </div>
    );
  }

  const width = 560;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(10, ...data.map((d) => Number(d[valueKey] || 0)));
  const points = data.map((d, i) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (data.length - 1)) * plotW;
    const y = padTop + plotH - (Number(d[valueKey] || 0) / maxVal) * plotH;
    return { x, y, item: d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`;

  return (
    <div className="chart-container">
      {hovered !== null && points[hovered] && (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
          {points[hovered].item[labelKey]}: {formatValue(points[hovered].item[valueKey])}
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <path d={areaPath} fill={color} opacity="0.12" />
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g
            key={i}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            style={{ cursor: 'pointer' }}
          >
            <circle
              cx={p.x}
              cy={p.y}
              r={hovered === i ? 6 : 4}
              fill={color}
              stroke="var(--bg-surface)"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="10.5"
              fill="var(--text-muted)"
            >
              {String(p.item[labelKey]).slice(0, 10)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
