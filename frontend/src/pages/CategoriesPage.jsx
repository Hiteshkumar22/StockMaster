import { useCallback, useEffect, useState } from 'react';
import { Edit2, Eye, Plus, Search, Tags, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { useConfirm } from '../hooks/useConfirm';
import { formatCurrency } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StockStatusBadge } from '../components/common/StatusBadge';

export function CategoriesPage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const { confirmState, confirm, handleClose } = useConfirm();
  const canManage = hasRole('Admin', 'Manager');
  const isAdmin = hasRole('Admin');

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', color: '#2563eb' });
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState(null);

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      const q = debouncedSearch ? `?search=${encodeURIComponent(debouncedSearch)}` : '';
      const res = await apiRequest(`/api/categories${q}`);
      setCategories(res.categories || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, toast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories, syncVersion]);

  const openModal = (cat = null) => {
    setEditing(cat);
    setForm(
      cat
        ? { name: cat.name, description: cat.description || '', color: cat.color || '#2563eb' }
        : { name: '', description: '', color: '#2563eb' }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, {
          method: 'PUT',
          body: form,
        });
        toast.success('Category updated.');
      } else {
        await apiRequest('/api/categories', { method: 'POST', body: form });
        toast.success('Category created.');
      }
      setModalOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat) => {
    const ok = await confirm({
      title: 'Delete Category',
      message: `Delete category "${cat.name}"?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await apiRequest(`/api/categories/${cat.id}`, { method: 'DELETE' });
      toast.success('Category deleted.');
      notifyMutation();
    } catch (err) {
      if (err.code === 'CATEGORY_IN_USE' && isAdmin) {
        const count = err.details?.product_count ?? cat.product_count ?? 'some';
        const forceOk = await confirm({
          title: 'Category Has Assigned Products',
          message: `Category "${cat.name}" still has ${count} product(s) assigned to it. Delete this category anyway and move those products to "Uncategorized"?`,
          confirmLabel: 'Delete & Unassign',
          tone: 'danger',
        });
        if (!forceOk) return;
        try {
          await apiRequest(`/api/categories/${cat.id}?force=true`, { method: 'DELETE' });
          toast.success('Category deleted and products moved to Uncategorized.');
          notifyMutation();
        } catch (forceErr) {
          toast.error(forceErr.message);
        }
        return;
      }
      toast.error(err.message);
    }
  };

  const openDetail = async (cat) => {
    try {
      const res = await apiRequest(`/api/categories/${cat.id}`);
      setDetailData(res);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-subtitle">
            Organize products into clear groups with live SKU counts and safe deletion checks.
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={() => openModal()}>
            <Plus size={17} />
            Add Category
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
              placeholder="Search categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={5} />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="No categories found"
            description="Create categories to group products and view category-wise inventory valuations."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Products</th>
                  <th>Total Units</th>
                  <th>Stock Value</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 4,
                            background: cat.color || '#2563eb',
                            flexShrink: 0,
                          }}
                        />
                        <strong>{cat.name}</strong>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: 320 }}>
                      {cat.description || '—'}
                    </td>
                    <td className="mono">{cat.product_count ?? 0}</td>
                    <td className="mono">{cat.total_units ?? 0}</td>
                    <td className="tabular">
                      {formatCurrency(cat.total_value || 0, currencySymbol)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="View Products"
                          onClick={() => openDetail(cat)}
                        >
                          <Eye size={16} />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              title="Edit"
                              onClick={() => openModal(cat)}
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              style={{ color: 'var(--danger-text)' }}
                              title="Delete"
                              onClick={() => handleDelete(cat)}
                            >
                              <Trash2 size={16} />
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
        title={editing ? 'Edit Category' : 'New Category'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="cat-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
            </button>
          </>
        }
      >
        <form id="cat-form" onSubmit={handleSave} className="form-grid">
          <div className="form-group">
            <label className="form-label">
              Category Name<span className="form-required">*</span>
            </label>
            <input
              className="form-control"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Tag Color</label>
            <input
              type="color"
              className="form-control"
              style={{ height: 42, padding: 4 }}
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
            />
          </div>
          <div className="form-group full">
            <label className="form-label">Description</label>
            <textarea
              rows={3}
              className="form-control"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.category?.name || 'Category Details'}
        size="lg"
      >
        {detailData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ color: 'var(--text-secondary)' }}>
              {detailData.category.description || 'No description provided.'}
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailData.products || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No products assigned to this category.
                      </td>
                    </tr>
                  ) : (
                    detailData.products.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.sku}</td>
                        <td>{p.name}</td>
                        <td className="mono">{p.quantity}</td>
                        <td>
                          <StockStatusBadge quantity={p.quantity} minLevel={p.min_stock_level} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog state={confirmState} onClose={handleClose} />
    </div>
  );
}
