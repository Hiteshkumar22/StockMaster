import { useState } from 'react';

/**
 * Interactive SVG Donut Chart for stock health & category valuation breakdowns.
 */
export function DonutChart({
  data = [],
  labelKey = 'label',
  valueKey = 'value',
  colors = ['#059669', '#d97706', '#dc2626', '#2563eb', '#7c3aed', '#0284c7'],
  centerLabel = 'Total',
  formatValue = (v) => String(v),
}) {
  const [activeIdx, setActiveIdx] = useState(null);
  const total = data.reduce((acc, item) => acc + Number(item[valueKey] || 0), 0);

  if (data.length === 0 || total === 0) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
        No distribution data yet.
      </div>
    );
  }

  const size = 180;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const segments = data.map((item, idx) => {
    const val = Number(item[valueKey] || 0);
    const ratio = val / total;
    const dash = ratio * circumference;
    const offset = -cumulative * circumference;
    cumulative += ratio;
    return {
      ...item,
      val,
      ratio,
      dash,
      offset,
      color: colors[idx % colors.length],
    };
  });

  const focused = activeIdx !== null ? segments[activeIdx] : null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
      }}
    >
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg, idx) => (
            <circle
              key={idx}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={activeIdx === idx ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={`${seg.dash} ${circumference}`}
              strokeDashoffset={seg.offset}
              style={{ cursor: 'pointer', transition: 'stroke-width 150ms ease' }}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
            />
          ))}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
            padding: 20,
          }}
        >
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            {focused ? focused[labelKey] : centerLabel}
          </span>
          <span style={{ fontSize: '1.05rem', fontWeight: 700 }}>
            {focused ? formatValue(focused.val) : formatValue(total)}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160, flex: '1 1 160px' }}>
        {segments.map((seg, idx) => (
          <div
            key={idx}
            onMouseEnter={() => setActiveIdx(idx)}
            onMouseLeave={() => setActiveIdx(null)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '4px 8px',
              borderRadius: 'var(--radius-sm)',
              background: activeIdx === idx ? 'var(--bg-subtle)' : 'transparent',
              cursor: 'pointer',
              fontSize: '0.84rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: seg.color,
                  flexShrink: 0,
                }}
              />
              {seg[labelKey]}
            </span>
            <span className="tabular" style={{ fontWeight: 600 }}>
              {formatValue(seg.val)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
