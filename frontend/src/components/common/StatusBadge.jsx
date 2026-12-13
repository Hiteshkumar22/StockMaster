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
    inactive: { cls: 'badge-neutral', label: 'Inactive' },
    archived: { cls: 'badge-neutral', label: 'Archived' },
    pending: { cls: 'badge-warning', label: 'Pending' },
    accepted: { cls: 'badge-info', label: 'Accepted' },
    rejected: { cls: 'badge-danger', label: 'Rejected' },
    packed: { cls: 'badge-primary', label: 'Packed' },
    dispatched: { cls: 'badge-info', label: 'Dispatched' },
    delivered: { cls: 'badge-success', label: 'Delivered' },
    received: { cls: 'badge-success', label: 'Received' },
    cancelled: { cls: 'badge-danger', label: 'Cancelled' },
    unpaid: { cls: 'badge-warning', label: 'Unpaid' },
    payment_submitted: { cls: 'badge-info', label: 'Payment Submitted' },
    paid: { cls: 'badge-success', label: 'Paid' },
    paid_cash: { cls: 'badge-success', label: 'Paid (Cash)' },
    paid_upi_confirmed: { cls: 'badge-success', label: 'Paid (UPI)' },
    paid_card_confirmed: { cls: 'badge-success', label: 'Paid (Card)' },
    cash: { cls: 'badge-success', label: 'Cash' },
    upi: { cls: 'badge-primary', label: 'UPI' },
    card: { cls: 'badge-info', label: 'Card' },
    cod: { cls: 'badge-warning', label: 'Cash on Delivery' },
    pay_later: { cls: 'badge-neutral', label: 'Pay Later' },
    bank_transfer: { cls: 'badge-info', label: 'Bank Transfer' },
    stock_in: { cls: 'badge-success', label: 'Stock In' },
    stock_out: { cls: 'badge-danger', label: 'Stock Out' },
    damaged: { cls: 'badge-danger', label: 'Damaged' },
    expired: { cls: 'badge-warning', label: 'Expired' },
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
