import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  Layers,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  generateIdempotencyKey,
} from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { PageGuide } from '../components/common/PageGuide';

export function InventoryPage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const canAdjust = hasRole('Admin', 'Manager');

  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [valuation, setValuation] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState(null); // 'stock_in' | 'stock_out' | 'adjust'
  const [selectedProductId, setSelectedProductId] = useState('');
  const [adjMode, setAdjMode] = useState('adjustment_set');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: '12' });
      if (typeFilter) params.set('type', typeFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);

      const [txRes, valRes, prodRes] = await Promise.all([
        apiRequest(`/api/inventory/transactions?${params.toString()}`),
        apiRequest('/api/inventory/valuation'),
        apiRequest('/api/products?limit=100&status=active'),
      ]);
      setTransactions(txRes.transactions || []);
      setPagination(txRes.pagination);
      setValuation(valRes);
      setProducts(prodRes.products || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, debouncedSearch, toast]);

  useEffect(() => {
    loadData();
  }, [loadData, syncVersion]);

  const openMovementModal = (mode) => {
    setModalMode(mode);
    setSelectedProductId(products[0]?.id || '');
    setQuantity('');
    setReason('');
    setReference('');
    setAdjMode('adjustment_set');
    setIdempotencyKey(generateIdempotencyKey(mode));
  };

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const handleMovementSubmit = async (e) => {
    e.preventDefault();
    if (!selectedProductId) {
      toast.warning('Please select a product.');
      return;
    }

    const endpoint =
      modalMode === 'stock_in'
        ? '/api/inventory/stock-in'
        : modalMode === 'stock_out'
        ? '/api/inventory/stock-out'
        : '/api/inventory/adjust';

    const body = {
      product_id: selectedProductId,
      quantity: Number(quantity),
      reason: reason.trim(),
      reference: reference.trim(),
      idempotency_key: idempotencyKey,
    };
    if (modalMode === 'adjust') {
      body.mode = adjMode;
    }

    try {
      setSubmitting(true);
      const res = await apiRequest(endpoint, { method: 'POST', body });
      toast.success(res.message);
      setModalMode(null);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">My Stock &amp; Movement History</h1>
          <p className="page-subtitle">
            Use POS Billing for daily customer sales and My Orders for supplier deliveries. Use manual Stock-In/Out or Damaged/Expired adjustments here for exceptional corrections.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-success"
            onClick={() => openMovementModal('stock_in')}
          >
            <ArrowDownLeft size={17} />
            Stock In
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openMovementModal('stock_out')}
          >
            <ArrowUpRight size={17} />
            Stock Out
          </button>
          {canAdjust && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openMovementModal('adjust')}
            >
              <SlidersHorizontal size={16} />
              Adjust Stock
            </button>
          )}
        </div>
      </div>

      <PageGuide
        purpose="Shows your complete stock movement ledger—every supplier delivery, POS sale, manual adjustment, and damaged/expired write-off."
        who="All shop roles can view; Owners/Managers can perform reconciliation or damaged/expired stock adjustments."
        actionHint="Use Adjust Stock to record Damaged or Expired products or reconcile physical shelf counts."
        resultHint="Stock never drops below zero and every change records the responsible employee."
        nextStepLabel="Billing Counter (POS)"
        nextStepTo="/pos"
      />

      {/* Valuation Summary Cards */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Active SKUs</span>
            <div className="kpi-icon primary">
              <Layers size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(valuation?.total_skus)}</div>
          <div className="kpi-meta">{formatNumber(valuation?.total_units)} total units</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Cost Valuation</span>
            <div className="kpi-icon info">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(valuation?.total_cost_value, currencySymbol)}
          </div>
          <div className="kpi-meta">Capital invested in stock</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Retail Valuation</span>
            <div className="kpi-icon success">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(valuation?.total_retail_value, currencySymbol)}
          </div>
          <div className="kpi-meta">Gross selling value</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Potential Margin</span>
            <div className="kpi-icon warning">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(valuation?.potential_margin, currencySymbol)}
          </div>
          <div className="kpi-meta">Estimated gross profit</div>
        </div>
      </div>

      {/* Transaction History Ledger */}
      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search product, SKU, reason, reference, or employee..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="form-control filter-select"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Movement Types</option>
            <option value="stock_in">Stock In</option>
            <option value="stock_out">Stock Out</option>
            <option value="damaged">Damaged Write-Off</option>
            <option value="expired">Expired Write-Off</option>
            <option value="adjustment_add">Adjustment (+)</option>
            <option value="adjustment_sub">Adjustment (-)</option>
            <option value="adjustment_set">Adjustment (Set)</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : transactions.length === 0 ? (
          <EmptyState
            title="No inventory transactions found"
            description="Record a stock-in or stock-out operation to see live movement tracking."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Before → After</th>
                    <th>Delta</th>
                    <th>Value</th>
                    <th>Reason &amp; Ref</th>
                    <th>Employee</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{tx.product_name}</div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {tx.product_sku}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={tx.type} />
                      </td>
                      <td className="mono">
                        {tx.previous_quantity} → <strong>{tx.new_quantity}</strong>
                      </td>
                      <td
                        className="mono"
                        style={{
                          fontWeight: 700,
                          color: tx.quantity_change >= 0 ? 'var(--success-text)' : 'var(--danger-text)',
                        }}
                      >
                        {tx.quantity_change >= 0 ? `+${tx.quantity_change}` : tx.quantity_change}
                      </td>
                      <td className="tabular">
                        {formatCurrency(tx.total_value, currencySymbol)}
                      </td>
                      <td>
                        <div>{tx.reason}</div>
                        {tx.reference && (
                          <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Ref: {tx.reference}
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{tx.performed_by?.name || 'System'}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {tx.performed_by?.role}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Stock Movement Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={
          modalMode === 'stock_in'
            ? 'Record Stock-In'
            : modalMode === 'stock_out'
            ? 'Record Stock-Out'
            : 'Stock Audit Adjustment'
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalMode(null)}>
              Cancel
            </button>
            <button type="submit" form="movement-form" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Processing...' : 'Submit Transaction'}
            </button>
          </>
        }
      >
        <form id="movement-form" onSubmit={handleMovementSubmit} className="form-grid">
          <div className="form-group full">
            <label className="form-label">
              Select Product<span className="form-required">*</span>
            </label>
            <select
              className="form-control"
              required
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
            >
              <option value="">Choose a product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Available: {p.quantity}
                </option>
              ))}
            </select>
            {selectedProduct && (
              <span className="form-help">
                Current stock: <strong>{selectedProduct.quantity}</strong> {selectedProduct.unit} (Min:{' '}
                {selectedProduct.min_stock_level})
              </span>
            )}
          </div>

          {modalMode === 'adjust' && (
            <div className="form-group full">
              <label className="form-label">Adjustment Mode</label>
              <select
                className="form-control"
                value={adjMode}
                onChange={(e) => setAdjMode(e.target.value)}
              >
                <option value="adjustment_set">Set exact physical count</option>
                <option value="adjustment_add">Add surplus units (+)</option>
                <option value="adjustment_sub">Deduct missing units (-)</option>
                <option value="damaged">Write off Damaged units (-)</option>
                <option value="expired">Write off Expired units (-)</option>
              </select>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">
              {modalMode === 'adjust' && adjMode === 'adjustment_set' ? 'New Exact Quantity' : 'Quantity'}
              <span className="form-required">*</span>
            </label>
            <input
              type="number"
              min={modalMode === 'adjust' && adjMode === 'adjustment_set' ? '0' : '1'}
              className="form-control"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Enter units"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Reference / Invoice #</label>
            <input
              className="form-control mono"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. INV-2041"
            />
          </div>

          <div className="form-group full">
            <label className="form-label">Reason / Notes</label>
            <input
              className="form-control"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer order dispatch, supplier delivery, cycle count"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
