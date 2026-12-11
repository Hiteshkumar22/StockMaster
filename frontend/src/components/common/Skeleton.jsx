export function SkeletonBox({ height = 16, width = '100%', style = {} }) {
  return <div className="skeleton" style={{ height, width, ...style }} />;
}

export function TableSkeleton({ rows = 5, columns = 5 }) {
  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: 12,
          }}
        >
          {Array.from({ length: columns }).map((__, cIdx) => (
            <SkeletonBox key={cIdx} height={18} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <SkeletonBox width={220} height={28} />
        <SkeletonBox width={140} height={36} />
      </div>
      <div className="grid-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="card kpi-card">
            <SkeletonBox width="60%" height={14} />
            <SkeletonBox width="45%" height={28} />
            <SkeletonBox width="80%" height={12} />
          </div>
        ))}
      </div>
      <div className="card">
        <TableSkeleton rows={6} columns={5} />
      </div>
    </div>
  );
}
