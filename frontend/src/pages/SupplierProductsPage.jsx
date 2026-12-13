import { useCallback, useEffect, useState } from 'react';
import { Edit2, Package, Plus, Search } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { PageGuide } from '../components/common/PageGuide';

const INITIAL = {
  name: '',
  brand: '',
  category_name: 'Beverages',
  size_label: '750ml Bottle',
  sku: '',
  barcode: '',
  wholesale_price: '',
  mrp: '',
  available_quantity: '100',
  min_order_quantity: '10',
  description: '',
};

export function SupplierProductsPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL);
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      const q = debounced ? `?search=${encodeURIComponent(debounced)}` : '';
      const res = await apiRequest(`/api/supplier-portal/products${q}`);
      setProducts(res.products || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [debounced, toast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, syncVersion]);

  const openModal = (p = null) => {
    setEditing(p);
    setForm(
      p
        ? {
            name: p.name,
            brand: p.brand || '',
            category_name: p.category_name || 'Beverages',
            size_label: p.size_label || '',
            sku: p.sku,
            barcode: p.barcode || '',
            wholesale_price: String(p.wholesale_price),
            mrp: String(p.mrp || ''),
            available_quantity: String(p.available_quantity),
            min_order_quantity: String(p.min_order_quantity || 1),
            description: p.description || '',
          }
        : INITIAL
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      wholesale_price: Number(form.wholesale_price),
      mrp: Number(form.mrp || form.wholesale_price),
      available_quantity: Number(form.available_quantity),
      min_order_quantity: Number(form.min_order_quantity),
    };
    try {
      setSaving(true);
      if (editing) {
        await apiRequest(`/api/supplier-portal/products/${editing.id}`, {
          method: 'PUT',
          body: payload,
        });
        toast.success('Wholesale listing updated.');
      } else {
        await apiRequest('/api/supplier-portal/products', {
          method: 'POST',
          body: payload,
        });
        toast.success('Product published to B2B Marketplace!');
      }
      setModalOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Wholesale Products</h1>
          <p className="page-subtitle">
            Publish items, set wholesale prices, and manage available vs reserved stock for shopkeepers.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openModal()}>
          <Plus size={16} /> Add Wholesale Product
        </button>
      </div>

      <PageGuide
        purpose="Products added here appear immediately in the Shopkeeper B2B Marketplace."
        who="Supplier Owners and Managers."
        actionHint="Set wholesale price, available stock, and Minimum Order Quantity (MOQ)."
        resultHint="When shopkeepers place orders, StockMaster automatically reserves stock from Available to Reserved."
        nextStepLabel="Incoming Orders"
        nextStepTo="/supplier/orders"
      />

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search product name, brand, or SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No wholesale products published"
            description="Add your first wholesale product so shopkeepers can browse and order from you."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category / Size</th>
                  <th>Wholesale Price</th>
                  <th>Available / Reserved</th>
                  <th>MOQ</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Edit</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img
                          src={p.image_url || '/products/grocery.svg'}
                          alt={p.name}
                          className="product-thumb-sm"
                        />
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {p.brand ? `${p.brand} • ` : ''}{p.sku}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{p.category_name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.size_label}</div>
                    </td>
                    <td className="tabular">
                      <strong>{formatCurrency(p.wholesale_price, currencySymbol)}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        MRP: {formatCurrency(p.mrp, currencySymbol)}
                      </div>
                    </td>
                    <td className="mono">
                      <strong>{p.available_quantity}</strong> avail • {p.reserved_quantity || 0} reserved
                    </td>
                    <td className="mono">{p.min_order_quantity}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => openModal(p)}>
                        <Edit2 size={16} />
                      </button>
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
        title={editing ? `Edit Wholesale Product — ${editing.sku}` : 'Add Wholesale Product'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="sup-prod-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Publish Product'}
            </button>
          </>
        }
      >
        <form id="sup-prod-form" onSubmit={handleSave} className="form-grid">
          <div className="form-group">
            <label className="form-label">Product Name<span className="form-required">*</span></label>
            <input className="form-control" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Coca-Cola 750ml" />
          </div>
          <div className="form-group">
            <label className="form-label">Brand</label>
            <input className="form-control" value={form.brand} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} placeholder="Coca-Cola" />
          </div>
          <div className="form-group">
            <label className="form-label">Category<span className="form-required">*</span></label>
            <select className="form-control" value={form.category_name} onChange={(e) => setForm((f) => ({ ...f, category_name: e.target.value }))}>
              <option value="Beverages">Beverages</option>
              <option value="Groceries & Staples">Groceries &amp; Staples</option>
              <option value="Snacks & Biscuits">Snacks &amp; Biscuits</option>
              <option value="Personal Care">Personal Care</option>
              <option value="Electronics">Electronics</option>
              <option value="Packaging">Packaging</option>
              <option value="Hardware & Tools">Hardware &amp; Tools</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Size / Pack Label</label>
            <input className="form-control" value={form.size_label} onChange={(e) => setForm((f) => ({ ...f, size_label: e.target.value }))} placeholder="750ml Bottle" />
          </div>
          <div className="form-group">
            <label className="form-label">SKU<span className="form-required">*</span></label>
            <input className="form-control mono" required disabled={Boolean(editing)} value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))} placeholder="BEV-CC-750" />
          </div>
          <div className="form-group">
            <label className="form-label">Barcode</label>
            <input className="form-control mono" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} placeholder="8901764011001" />
          </div>
          <div className="form-group">
            <label className="form-label">Wholesale Price ({currencySymbol})<span className="form-required">*</span></label>
            <input type="number" step="0.01" min="0.01" required className="form-control" value={form.wholesale_price} onChange={(e) => setForm((f) => ({ ...f, wholesale_price: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Suggested Retail MRP ({currencySymbol})</label>
            <input type="number" step="0.01" min="0" className="form-control" value={form.mrp} onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Available Stock<span className="form-required">*</span></label>
            <input type="number" min="0" required className="form-control" value={form.available_quantity} onChange={(e) => setForm((f) => ({ ...f, available_quantity: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Minimum Order Qty (MOQ)</label>
            <input type="number" min="1" required className="form-control" value={form.min_order_quantity} onChange={(e) => setForm((f) => ({ ...f, min_order_quantity: e.target.value }))} />
          </div>
          <div className="form-group full">
            <label className="form-label">Description</label>
            <textarea rows={2} className="form-control" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
