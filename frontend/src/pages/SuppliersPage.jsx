import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, Eye, Plus, RotateCcw, Search, Truck } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { useConfirm } from '../hooks/useConfirm';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

const EMPTY_FORM = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
};

export function SuppliersPage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const { confirmState, confirm, handleClose } = useConfirm();
  const canManage = hasRole('Admin', 'Manager');

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('active');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState(null);

  const loadSuppliers = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ status: statusFilter });
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await apiRequest(`/api/suppliers?${params.toString()}`);
      setSuppliers(res.suppliers || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, toast]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers, syncVersion]);

  const openModal = (sup = null) => {
    setEditing(sup);
    setForm(
      sup
        ? {
            name: sup.name || '',
            contact_person: sup.contact_person || '',
            phone: sup.phone || '',
            email: sup.email || '',
            address: sup.address || '',
          }
        : EMPTY_FORM
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      if (editing) {
        await apiRequest(`/api/suppliers/${editing.id}`, { method: 'PUT', body: form });
        toast.success('Supplier updated.');
      } else {
        await apiRequest('/api/suppliers', { method: 'POST', body: form });
        toast.success('Supplier created.');
      }
      setModalOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (sup) => {
    const isArchived = sup.status === 'archived';
    const ok = await confirm({
      title: isArchived ? 'Restore Supplier' : 'Archive Supplier',
      message: isArchived
        ? `Restore "${sup.name}" to active suppliers?`
        : `Archive "${sup.name}"? Past purchase orders and product links will remain preserved.`,
      confirmLabel: isArchived ? 'Restore' : 'Archive',
      tone: isArchived ? 'primary' : 'danger',
    });
    if (!ok) return;

    try {
      if (isArchived) {
        await apiRequest(`/api/suppliers/${sup.id}`, {
          method: 'PATCH',
          body: { status: 'active' },
        });
        toast.success('Supplier restored.');
      } else {
        await apiRequest(`/api/suppliers/${sup.id}`, { method: 'DELETE' });
        toast.success('Supplier archived.');
      }
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openDetail = async (sup) => {
    try {
      const res = await apiRequest(`/api/suppliers/${sup.id}`);
      setDetailData(res);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Suppliers</h1>
          <p className="page-subtitle">
            Manage vendor contacts, supplied catalog items, and purchase order history.
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={() => openModal()}>
            <Plus size={17} />
            Add Supplier
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search supplier name, contact person, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="form-control filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="active">Active Suppliers</option>
            <option value="archived">Archived</option>
            <option value="all">All Suppliers</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : suppliers.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No suppliers found"
            description="Add your vendors to link products and raise purchase orders."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Contact</th>
                  <th>Address</th>
                  <th>Products</th>
                  <th>Orders / Spend</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {s.contact_person || 'Primary Contact'}
                      </div>
                    </td>
                    <td>
                      <div className="mono" style={{ fontSize: '0.82rem' }}>
                        {s.phone}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {s.email}
                      </div>
                    </td>
                    <td style={{ maxWidth: 240, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                      {s.address || '—'}
                    </td>
                    <td className="mono">{s.product_count ?? 0}</td>
                    <td>
                      <div>{s.order_count ?? 0} PO(s)</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatCurrency(s.total_spend || 0, currencySymbol)}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="View Supplied Products & History"
                          onClick={() => openDetail(s)}
                        >
                          <Eye size={16} />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              title="Edit"
                              onClick={() => openModal(s)}
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              title={s.status === 'archived' ? 'Restore' : 'Archive'}
                              onClick={() => handleArchiveToggle(s)}
                            >
                              {s.status === 'archived' ? <RotateCcw size={16} /> : <Archive size={16} />}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Supplier — ${editing.name}` : 'Add Supplier'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="sup-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Supplier'}
            </button>
          </>
        }
      >
        <form id="sup-form" onSubmit={handleSave} className="form-grid">
          <div className="form-group">
            <label className="form-label">
              Supplier Name<span className="form-required">*</span>
            </label>
            <input
              className="form-control"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Contact Person</label>
            <input
              className="form-control"
              value={form.contact_person}
              onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              Contact Number<span className="form-required">*</span>
            </label>
            <input
              className="form-control"
              required
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              Email Address<span className="form-required">*</span>
            </label>
            <input
              type="email"
              className="form-control"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>
          <div className="form-group full">
            <label className="form-label">Address</label>
            <textarea
              rows={2}
              className="form-control"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.supplier?.name || 'Supplier Profile'}
        size="lg"
      >
        {detailData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="grid-2" style={{ fontSize: '0.88rem' }}>
              <div>
                <strong>Contact Person:</strong> {detailData.supplier.contact_person || '—'}
              </div>
              <div>
                <strong>Phone:</strong> <span className="mono">{detailData.supplier.phone}</span>
              </div>
              <div>
                <strong>Email:</strong> {detailData.supplier.email}
              </div>
              <div>
                <strong>Address:</strong> {detailData.supplier.address || '—'}
              </div>
            </div>

            <div>
              <h4 style={{ marginBottom: 8 }}>Supplied Products ({detailData.products.length})</h4>
              {detailData.products.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                  No products currently assigned to this supplier.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Product</th>
                        <th>Stock</th>
                        <th>Purchase Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailData.products.map((p) => (
                        <tr key={p.id}>
                          <td className="mono">{p.sku}</td>
                          <td>{p.name}</td>
                          <td className="mono">{p.quantity}</td>
                          <td className="tabular">
                            {formatCurrency(p.purchase_price, currencySymbol)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h4 style={{ marginBottom: 8 }}>
                Purchase Order History ({detailData.purchase_orders.length})
              </h4>
              {detailData.purchase_orders.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                  No purchase orders raised for this supplier yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>PO #</th>
                        <th>Date</th>
                        <th>Items</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailData.purchase_orders.map((po) => (
                        <tr key={po.id}>
                          <td className="mono" style={{ fontWeight: 600 }}>
                            {po.po_number}
                          </td>
                          <td style={{ fontSize: '0.8rem' }}>{formatDateTime(po.created_at)}</td>
                          <td>{po.items?.length || 0}</td>
                          <td className="tabular">
                            {formatCurrency(po.total_amount, currencySymbol)}
                          </td>
                          <td>
                            <StatusBadge status={po.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog state={confirmState} onClose={handleClose} />
    </div>
  );
}
