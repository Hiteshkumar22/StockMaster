import { useState } from 'react';

/**
 * Responsive interactive dual-series SVG Bar Chart (Stock In vs Stock Out).
 */
export function BarChart({
  data = [],
  labelKey = 'label',
  series = [
    { key: 'stock_in', name: 'Stock In', color: '#059669' },
    { key: 'stock_out', name: 'Stock Out', color: '#2563eb' },
  ],
  height = 240,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
        No chart data available for this range.
      </div>
    );
  }

  const width = 620;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    10,
    ...data.flatMap((d) => series.map((s) => Number(d[s.key] || 0)))
  );
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));

  const groupW = plotW / data.length;
  const barW = Math.min(22, Math.max(8, (groupW - 14) / series.length));

  return (
    <div className="chart-container">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 10,
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 16, fontSize: '0.8rem' }}>
          {series.map((s) => (
            <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: s.color,
                  display: 'inline-block',
                }}
              />
              {s.name}
            </span>
          ))}
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {data[hoveredIdx][labelKey]}:{' '}
            {series
              .map((s) => `${s.name} ${Number(data[hoveredIdx][s.key] || 0)}`)
              .join(' • ')}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Inventory movement bar chart"
      >
        {yTicks.map((val, i) => {
          const y = padTop + plotH - (val / maxVal) * plotH;
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border-color)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((item, idx) => {
          const groupCenter = padLeft + idx * groupW + groupW / 2;
          const totalBarsW = series.length * barW + (series.length - 1) * 4;
          const startX = groupCenter - totalBarsW / 2;
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={padLeft + idx * groupW}
                y={padTop}
                width={groupW}
                height={plotH}
                fill={isHovered ? 'var(--bg-subtle)' : 'transparent'}
                rx="6"
              />
              {series.map((s, sIdx) => {
                const val = Number(item[s.key] || 0);
                const barH = Math.max(2, (val / maxVal) * plotH);
                const x = startX + sIdx * (barW + 4);
                const y = padTop + plotH - barH;
                return (
                  <rect
                    key={s.key}
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="4"
                    fill={s.color}
                    opacity={hoveredIdx === null || isHovered ? 0.92 : 0.5}
                  />
                );
              })}
              <text
                x={groupCenter}
                y={height - 10}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-muted)"
              >
                {String(item[labelKey]).slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
