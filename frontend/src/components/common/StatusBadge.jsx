export function StockStatusBadge({ quantity, minLevel }) {
  const qty = Number(quantity || 0);
  const min = Number(minLevel || 0);
  if (qty <= 0) {
    return <span className="badge badge-danger">Out of Stock</span>;
  }
  if (qty <= min) {
    return <span className="badge badge-warning">Low Stock</span>;
  }
  return <span className="badge badge-success">In Stock</span>;
}

export function StatusBadge({ status }) {
  const map = {
    active: { cls: 'badge-success', label: 'Active' },
    archived: { cls: 'badge-neutral', label: 'Archived' },
    pending: { cls: 'badge-warning', label: 'Pending' },
    received: { cls: 'badge-success', label: 'Received' },
    cancelled: { cls: 'badge-danger', label: 'Cancelled' },
    stock_in: { cls: 'badge-success', label: 'Stock In' },
    stock_out: { cls: 'badge-danger', label: 'Stock Out' },
    adjustment_add: { cls: 'badge-info', label: 'Adj (+)' },
    adjustment_sub: { cls: 'badge-warning', label: 'Adj (-)' },
    adjustment_set: { cls: 'badge-primary', label: 'Adj (Set)' },
    critical: { cls: 'badge-danger', label: 'Critical' },
    warning: { cls: 'badge-warning', label: 'Warning' },
    info: { cls: 'badge-info', label: 'Info' },
    Admin: { cls: 'badge-primary', label: 'Admin' },
    Manager: { cls: 'badge-info', label: 'Manager' },
    Employee: { cls: 'badge-neutral', label: 'Employee' },
  };
  const cfg = map[status] || { cls: 'badge-neutral', label: String(status || '—') };
  return <span className={`badge ${cfg.cls}`}>{cfg.label}</span>;
}
