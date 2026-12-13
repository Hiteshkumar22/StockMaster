import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowUpDown,
  Download,
  Edit2,
  Eye,
  Package,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { useConfirm } from '../hooks/useConfirm';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Pagination } from '../components/common/Pagination';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge, StockStatusBadge } from '../components/common/StatusBadge';
import { BarcodeView } from '../components/common/BarcodeView';
import { PageGuide } from '../components/common/PageGuide';

const INITIAL_FORM = {
  name: '',
  sku: '',
  barcode: '',
  category_id: '',
  supplier_id: '',
  purchase_price: '',
  selling_price: '',
  quantity: '0',
  min_stock_level: '10',
  unit: 'units',
  description: '',
};

export function ProductsPage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const { confirmState, confirm, handleClose } = useConfirm();
  const canManage = hasRole('Admin', 'Manager');
  const isAdmin = hasRole('Admin');

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [detailProduct, setDetailProduct] = useState(null);
  const [detailTransactions, setDetailTransactions] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('Parle Monaco 200g, SNK-MN-200, Snacks & Biscuits, 16, 20, 40, 10');
  const [importing, setImporting] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [catRes, supRes] = await Promise.all([
        apiRequest('/api/categories'),
        apiRequest('/api/suppliers?status=active'),
      ]);
      setCategories(catRes.categories || []);
      setSuppliers(supRes.suppliers || []);
    } catch {
      // handled on main load
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
        status: statusFilter,
        stock_state: stockFilter,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (categoryFilter) params.set('category_id', categoryFilter);
      if (supplierFilter) params.set('supplier_id', supplierFilter);

      const res = await apiRequest(`/api/products?${params.toString()}`);
      setProducts(res.products || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, stockFilter, sortBy, sortDir, debouncedSearch, categoryFilter, supplierFilter, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups, syncVersion]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, syncVersion]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm({
      ...INITIAL_FORM,
      category_id: categories[0]?.id || '',
      supplier_id: suppliers[0]?.id || '',
    });
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      category_id: product.category_id || '',
      supplier_id: product.supplier_id || '',
      purchase_price: String(product.purchase_price ?? ''),
      selling_price: String(product.selling_price ?? ''),
      quantity: String(product.quantity ?? 0),
      min_stock_level: String(product.min_stock_level ?? 10),
      unit: product.unit || 'units',
      description: product.description || '',
    });
    setModalOpen(true);
  };

  const openDetailModal = async (product) => {
    setDetailProduct(product);
    setDetailLoading(true);
    try {
      const res = await apiRequest(`/api/products/${product.id}`);
      setDetailProduct(res.product);
      setDetailTransactions(res.transactions || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.category_id) {
      toast.warning('Please create/select a category first.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      category_id: form.category_id,
      supplier_id: form.supplier_id || null,
      purchase_price: Number(form.purchase_price),
      selling_price: Number(form.selling_price),
      min_stock_level: Number(form.min_stock_level),
      unit: form.unit.trim() || 'units',
      description: form.description.trim(),
    };

    if (!editingProduct) {
      payload.quantity = Number(form.quantity || 0);
    }

    try {
      setSaving(true);
      if (editingProduct) {
        await apiRequest(`/api/products/${editingProduct.id}`, {
          method: 'PUT',
          body: payload,
        });
        toast.success('Product updated successfully.');
      } else {
        await apiRequest('/api/products', {
          method: 'POST',
          body: payload,
        });
        toast.success('Product created successfully.');
      }
      setModalOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (product) => {
    const isArchived = product.status === 'archived';
    const ok = await confirm({
      title: isArchived ? 'Restore Product' : 'Archive Product',
      message: isArchived
        ? `Restore "${product.name}" back to active catalog?`
        : `Archive "${product.name}"? Historical transactions remain intact, and you can restore it anytime.`,
      confirmLabel: isArchived ? 'Restore' : 'Archive',
      tone: isArchived ? 'primary' : 'danger',
    });
    if (!ok) return;

    try {
      if (isArchived) {
        await apiRequest(`/api/products/${product.id}`, {
          method: 'PATCH',
          body: { status: 'active' },
        });
        toast.success('Product restored to active catalog.');
      } else {
        await apiRequest(`/api/products/${product.id}`, { method: 'DELETE' });
        toast.success('Product archived.');
      }
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handlePermanentDelete = async (product) => {
    const ok = await confirm({
      title: 'Permanently Delete Product',
      message: `Permanently delete "${product.name}" (${product.sku})? This removes it permanently from your product catalog.`,
      confirmLabel: 'Delete Forever',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await apiRequest(`/api/products/${product.id}?permanent=true`, { method: 'DELETE' });
      toast.success('Product permanently deleted.');
      notifyMutation();
    } catch (err) {
      if (err.code === 'PRODUCT_HAS_HISTORY' && isAdmin) {
        const forceOk = await confirm({
          title: 'Product Has Transaction History',
          message: `"${product.name}" has past sales, purchase order, or stock movement records. Permanently delete this product anyway? (Historical bills and audit logs stay intact.)`,
          confirmLabel: 'Force Delete Forever',
          tone: 'danger',
        });
        if (!forceOk) return;
        try {
          await apiRequest(`/api/products/${product.id}?permanent=true&force=true`, {
            method: 'DELETE',
          });
          toast.success('Product permanently deleted.');
          notifyMutation();
        } catch (forceErr) {
          toast.error(forceErr.message);
        }
        return;
      }
      toast.error(err.message);
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const rows = lines.map((line) => {
      const [name = '', sku = '', category_name = 'General', purchase_price = '0', selling_price = '0', quantity = '0', min_stock_level = '10'] =
        line.split(',').map((c) => c.trim());
      return {
        name,
        sku,
        category_name,
        purchase_price: Number(purchase_price),
        selling_price: Number(selling_price),
        quantity: Number(quantity),
        min_stock_level: Number(min_stock_level),
      };
    });

    try {
      setImporting(true);
      const res = await apiRequest('/api/products/bulk-import', {
        method: 'POST',
        body: { products: rows },
      });
      toast.success(`${res.message} (${res.skipped?.length || 0} skipped)`);
      setBulkOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Products</h1>
          <p className="page-subtitle">
            Manage shop items, SKUs (unique item codes), barcodes, purchase costs, and retail prices.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => downloadFile('/api/reports/export/csv?type=inventory', 'stockmaster_inventory.csv')}
          >
            <Download size={16} /> Export CSV
          </button>
          {canManage && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setBulkOpen(true)}>
                <Upload size={16} /> Bulk Import
              </button>
              <Link to="/marketplace" className="btn btn-secondary">
                <ShoppingBag size={16} /> Quick Reorder
              </Link>
              <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                <Plus size={17} /> Add Product
              </button>
            </>
          )}
        </div>
      </div>

      <PageGuide
        purpose="View and manage all products sold in your physical shop."
        who="Shop Owners & Managers can add/edit/import; Employees can search and check prices/barcodes."
        actionHint="Click Add Product, Bulk Import (CSV rows), or Quick Reorder to buy more from suppliers."
        resultHint="All active products appear immediately on your Billing Counter (POS) for fast customer sales."
        nextStepLabel="Sell Products (POS)"
        nextStepTo="/pos"
      />

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search by name, SKU, barcode, or supplier..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            className="form-control filter-select"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="form-control filter-select"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by supplier"
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            className="form-control filter-select"
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by stock state"
          >
            <option value="all">All Stock Levels</option>
            <option value="in_stock">Healthy Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>

          <select
            className="form-control filter-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All Statuses</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No matching products"
            description="No products matched your current filters. Try clearing filters or add a new SKU."
            action={
              canManage && (
                <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                  <Plus size={16} />
                  Add First Product
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>
                      <button type="button" className="sort-btn" onClick={() => toggleSort('name')}>
                        Product <ArrowUpDown size={13} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="sort-btn" onClick={() => toggleSort('sku')}>
                        SKU / Barcode <ArrowUpDown size={13} />
                      </button>
                    </th>
                    <th>Category</th>
                    <th>
                      <button type="button" className="sort-btn" onClick={() => toggleSort('purchase_price')}>
                        Cost / Sell <ArrowUpDown size={13} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="sort-btn" onClick={() => toggleSort('quantity')}>
                        Qty <ArrowUpDown size={13} />
                      </button>
                    </th>
                    <th>Health</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {p.supplier_name || 'No supplier linked'}
                        </div>
                      </td>
                      <td>
                        <div className="mono" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                          {p.sku}
                        </div>
                        <div
                          className="mono"
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <ScanBarcode size={12} /> {p.barcode || '—'}
                        </div>
                      </td>
                      <td>{p.category_name}</td>
                      <td className="tabular">
                        <div>{formatCurrency(p.purchase_price, currencySymbol)}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          Sell: {formatCurrency(p.selling_price, currencySymbol)}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {p.quantity}{' '}
                        <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                          (min {p.min_stock_level})
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <StockStatusBadge quantity={p.quantity} minLevel={p.min_stock_level} />
                          {p.status === 'archived' && <StatusBadge status="archived" />}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="View Details & Barcode"
                            onClick={() => openDetailModal(p)}
                          >
                            <Eye size={16} />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                title="Edit Product"
                                onClick={() => openEditModal(p)}
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                title={p.status === 'archived' ? 'Restore' : 'Archive'}
                                onClick={() => handleArchiveToggle(p)}
                              >
                                {p.status === 'archived' ? <RotateCcw size={16} /> : <Archive size={16} />}
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon"
                                  style={{ color: 'var(--danger-text)' }}
                                  title="Permanently Delete"
                                  onClick={() => handlePermanentDelete(p)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </>
                          )}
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

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? `Edit Product — ${editingProduct.sku}` : 'Add New Product'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="product-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="form-grid">
          <div className="form-group full">
            <label className="form-label">
              Product Name<span className="form-required">*</span>
            </label>
            <input
              className="form-control"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Wireless 2D Barcode Scanner"
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              SKU<span className="form-required">*</span>
            </label>
            <input
              className="form-control mono"
              required
              value={form.sku}
              onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
              placeholder="SM-ELC-009"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Barcode Value (leave blank to auto-generate)</label>
            <input
              className="form-control mono"
              value={form.barcode}
              onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
              placeholder="890100100099"
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              Category<span className="form-required">*</span>
            </label>
            <select
              className="form-control"
              required
              value={form.category_id}
              onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
            >
              <option value="">Select category...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Supplier</label>
            <select
              className="form-control"
              value={form.supplier_id}
              onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
            >
              <option value="">None / Unassigned</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">
              Purchase Price ({currencySymbol})<span className="form-required">*</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="form-control"
              required
              value={form.purchase_price}
              onChange={(e) => setForm((f) => ({ ...f, purchase_price: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              Selling Price ({currencySymbol})<span className="form-required">*</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="form-control"
              required
              value={form.selling_price}
              onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
            />
          </div>

          {!editingProduct && (
            <div className="form-group">
              <label className="form-label">Opening Quantity</label>
              <input
                type="number"
                min="0"
                className="form-control"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </div>
          )}

          <div className="form-group">
            <label className="form-label">
              Minimum Stock Alert Level<span className="form-required">*</span>
            </label>
            <input
              type="number"
              min="0"
              className="form-control"
              required
              value={form.min_stock_level}
              onChange={(e) => setForm((f) => ({ ...f, min_stock_level: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Unit</label>
            <input
              className="form-control"
              value={form.unit}
              onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
              placeholder="units, boxes, kg"
            />
          </div>

          <div className="form-group full">
            <label className="form-label">Description</label>
            <textarea
              rows={3}
              className="form-control"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Product specifications, storage location, or notes..."
            />
          </div>
        </form>
      </Modal>

      {/* Product Detail + Barcode Modal */}
      <Modal
        isOpen={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name || 'Product Details'}
        size="lg"
      >
        {detailProduct && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="grid-2">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.9rem' }}>
                <div>
                  <strong>SKU:</strong> <span className="mono">{detailProduct.sku}</span>
                </div>
                <div>
                  <strong>Category:</strong> {detailProduct.category_name}
                </div>
                <div>
                  <strong>Supplier:</strong> {detailProduct.supplier_name || '—'}
                </div>
                <div>
                  <strong>Available Stock:</strong>{' '}
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {detailProduct.quantity} {detailProduct.unit}
                  </span>{' '}
                  <StockStatusBadge
                    quantity={detailProduct.quantity}
                    minLevel={detailProduct.min_stock_level}
                  />
                </div>
                <div>
                  <strong>Pricing:</strong> Cost{' '}
                  {formatCurrency(detailProduct.purchase_price, currencySymbol)} / Sell{' '}
                  {formatCurrency(detailProduct.selling_price, currencySymbol)}
                </div>
                {detailProduct.description && (
                  <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
                    {detailProduct.description}
                  </p>
                )}
              </div>

              <BarcodeView value={detailProduct.barcode} label={detailProduct.sku} />
            </div>

            <div>
              <h4 style={{ marginBottom: 10 }}>Recent Stock Movements</h4>
              {detailLoading ? (
                <TableSkeleton rows={3} columns={4} />
              ) : detailTransactions.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  No stock movements recorded for this product yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Change</th>
                        <th>Reason</th>
                        <th>By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td style={{ fontSize: '0.8rem' }}>{formatDateTime(tx.created_at)}</td>
                          <td>
                            <StatusBadge status={tx.type} />
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {tx.quantity_change >= 0 ? `+${tx.quantity_change}` : tx.quantity_change}
                          </td>
                          <td>{tx.reason}</td>
                          <td>{tx.performed_by?.name}</td>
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

      <Modal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Import Products (CSV Lines)"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBulkOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="bulk-form" className="btn btn-primary" disabled={importing}>
              {importing ? 'Importing...' : 'Import Products'}
            </button>
          </>
        }
      >
        <form id="bulk-form" onSubmit={handleBulkImport} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="form-help">
            Enter one product per line as:{' '}
            <code>Name, SKU, Category, PurchasePrice, SellingPrice, Quantity, MinLevel</code>
          </p>
          <textarea
            rows={6}
            className="form-control mono"
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            required
          />
        </form>
      </Modal>

      <ConfirmDialog state={confirmState} onClose={handleClose} />
    </div>
  );
}
