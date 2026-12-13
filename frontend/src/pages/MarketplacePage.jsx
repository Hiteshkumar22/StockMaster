import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Search, ShoppingBag, ShoppingCart, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/Skeleton';
import { PageGuide, TermHint } from '../components/common/PageGuide';

export function MarketplacePage() {
  const { currencySymbol, business } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('name');

  const [qtyDraft, setQtyDraft] = useState({});
  const [cart, setCart] = useState([]); // [{ product, quantity }]
  const [cartOpen, setCartOpen] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState(business?.address || '');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  const loadMarketplace = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ sort_by: sortBy });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (categoryFilter) params.set('category', categoryFilter);
      if (supplierFilter) params.set('supplier_id', supplierFilter);
      if (maxPrice) params.set('max_price', maxPrice);

      const res = await apiRequest(`/api/marketplace/products?${params.toString()}`);
      setProducts(res.products || []);
      setSuppliers(res.suppliers || []);
      setCategories(res.categories || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [sortBy, debouncedSearch, categoryFilter, supplierFilter, maxPrice, toast]);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace, syncVersion]);

  const getDesiredQty = (item) => {
    const val = qtyDraft[item.id];
    if (val !== undefined) return Number(val);
    return Number(item.min_order_quantity || 1);
  };

  const addToCart = (item) => {
    const qty = getDesiredQty(item);
    const moq = Number(item.min_order_quantity || 1);
    if (qty < moq) {
      toast.warning(`Minimum order quantity for ${item.name} is ${moq}.`);
      return;
    }
    if (qty > Number(item.available_quantity || 0)) {
      toast.error(`Only ${item.available_quantity} units available from supplier.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === item.id);
      if (existing) {
        const nextQty = Math.min(item.available_quantity, existing.quantity + qty);
        return prev.map((c) => (c.product.id === item.id ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { product: item, quantity: qty }];
    });
    toast.success(`Added ${qty} x ${item.name} to order cart.`);
  };

  const updateCartQty = (prodId, nextQty) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== prodId) return c;
          const clamped = Math.min(c.product.available_quantity, Math.max(0, nextQty));
          return { ...c, quantity: clamped };
        })
        .filter((c) => c.quantity > 0)
    );
  };

  // Group cart items by supplier so multi-supplier orders are clearly separated
  const groupedCart = cart.reduce((acc, row) => {
    const sid = row.product.supplier_business_id;
    if (!acc[sid]) {
      acc[sid] = {
        supplier_id: sid,
        supplier_name: row.product.supplier_name,
        items: [],
        subtotal: 0,
      };
    }
    const lineTotal = row.quantity * Number(row.product.wholesale_price);
    acc[sid].items.push({ ...row, lineTotal });
    acc[sid].subtotal += lineTotal;
    return acc;
  }, {});

  const supplierGroups = Object.values(groupedCart);
  const grandTotal = supplierGroups.reduce((s, g) => s + g.subtotal, 0);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    try {
      setPlacing(true);
      const res = await apiRequest('/api/purchase-orders/b2b', {
        method: 'POST',
        body: {
          delivery_address: deliveryAddress.trim() || business?.name || 'Shop Address',
          payment_method: paymentMethod,
          notes: notes.trim(),
          items: cart.map((c) => ({
            supplier_product_id: c.product.id,
            quantity: c.quantity,
          })),
        },
      });
      toast.success(res.message);
      setCart([]);
      setCartOpen(false);
      notifyMutation();
      navigate('/purchase-orders');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Buy Products (B2B Wholesale Marketplace)</h1>
          <p className="page-subtitle">
            Browse live wholesale catalogs from registered distributors and place direct orders.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingCart size={17} />
          Order Cart ({cart.reduce((s, c) => s + c.quantity, 0)}) •{' '}
          {formatCurrency(grandTotal, currencySymbol)}
        </button>
      </div>

      <PageGuide
        purpose="Buy wholesale stock directly from suppliers registered on StockMaster—just like an e-commerce store."
        who="Shop Owners and Managers."
        actionHint="Select quantities (at least the supplier's MOQ), add to cart, review supplier-wise orders, and click Place Order."
        resultHint="Supplier gets an instant notification and reserves stock. Track progress and confirm delivery under My Orders."
        nextStepLabel="My Orders & Deliveries"
        nextStepTo="/purchase-orders"
      />

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search product name, brand, supplier, or SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="form-control filter-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            className="form-control filter-select"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            className="form-control"
            style={{ width: 140 }}
            placeholder="Max Price (₹)"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
          <select
            className="form-control filter-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="name">Sort: Name A-Z</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock">Highest Stock</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card">
          <TableSkeleton rows={5} columns={4} />
        </div>
      ) : products.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ShoppingBag}
            title="No wholesale products available"
            description="No registered suppliers have active listings matching your filter right now. You can still record internal orders for external suppliers on the My Orders page."
          />
        </div>
      ) : (
        <div className="marketplace-grid">
          {products.map((item) => {
            const avail = Number(item.available_quantity || 0);
            const moq = Number(item.min_order_quantity || 1);
            return (
              <div key={item.id} className="card card-interactive card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <img
                  src={item.image_url || '/products/grocery.svg'}
                  alt={item.name}
                  className="product-thumb"
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-info">{item.category_name}</span>
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {item.size_label}
                  </span>
                </div>
                <div>
                  <h3 style={{ fontSize: '1rem' }}>{item.name}</h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {item.brand ? `${item.brand} • ` : ''}
                    Supplier: <strong>{item.supplier_name}</strong>
                  </div>
                  <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    <TermHint term="SKU" />: {item.sku}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 'auto' }}>
                  <div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary-text)' }}>
                      {formatCurrency(item.wholesale_price, currencySymbol)}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      MRP: {formatCurrency(item.mrp, currencySymbol)} / unit
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 600, color: avail > 0 ? 'var(--success-text)' : 'var(--danger-text)' }}>
                      {avail > 0 ? `${avail} in stock` : 'Out of stock'}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      <TermHint term="MOQ" />: {moq}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <input
                    type="number"
                    min={moq}
                    max={Math.max(moq, avail)}
                    className="form-control mono"
                    style={{ width: 82 }}
                    value={qtyDraft[item.id] ?? moq}
                    onChange={(e) =>
                      setQtyDraft((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    aria-label={`Order quantity for ${item.name}`}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={avail < moq}
                    onClick={() => addToCart(item)}
                  >
                    <Plus size={15} /> Add to Cart
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Summary & Checkout Modal */}
      <Modal
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`Wholesale Order Summary (${supplierGroups.length} Supplier Order${supplierGroups.length === 1 ? '' : 's'})`}
        size="lg"
        footer={
          cart.length > 0 && (
            <>
              <div style={{ marginRight: 'auto', fontWeight: 800, fontSize: '1.05rem' }}>
                Grand Total: {formatCurrency(grandTotal, currencySymbol)}
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => setCartOpen(false)}>
                Keep Shopping
              </button>
              <button type="submit" form="b2b-checkout-form" className="btn btn-primary" disabled={placing}>
                {placing ? 'Placing Order...' : 'Place Order'}
              </button>
            </>
          )
        }
      >
        {cart.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your order cart is empty"
            description="Add wholesale products from the marketplace to place an order with your suppliers."
          />
        ) : (
          <form id="b2b-checkout-form" onSubmit={handlePlaceOrder} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {supplierGroups.length > 1 && (
              <div className="alert-banner info" style={{ marginBottom: 0 }}>
                Items from {supplierGroups.length} different suppliers will automatically be split
                into {supplierGroups.length} separate supplier orders.
              </div>
            )}

            {supplierGroups.map((group) => (
              <div key={group.supplier_id} className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <strong>Supplier: {group.supplier_name}</strong>
                  <strong className="tabular">
                    Subtotal: {formatCurrency(group.subtotal, currencySymbol)}
                  </strong>
                </div>
                {group.items.map((row) => (
                  <div
                    key={row.product.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 0',
                      borderTop: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{row.product.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatCurrency(row.product.wholesale_price, currencySymbol)} each (MOQ {row.product.min_order_quantity})
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-icon"
                        onClick={() => updateCartQty(row.product.id, row.quantity - 1)}
                      >
                        <Minus size={14} />
                      </button>
                      <span className="mono" style={{ minWidth: 32, textAlign: 'center', fontWeight: 700 }}>
                        {row.quantity}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-icon"
                        onClick={() => updateCartQty(row.product.id, row.quantity + 1)}
                      >
                        <Plus size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        style={{ color: 'var(--danger-text)' }}
                        onClick={() => updateCartQty(row.product.id, 0)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="tabular" style={{ minWidth: 80, textAlign: 'right', fontWeight: 700 }}>
                      {formatCurrency(row.lineTotal, currencySymbol)}
                    </div>
                  </div>
                ))}
              </div>
            ))}

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">
                  Shop Delivery Address<span className="form-required">*</span>
                </label>
                <input
                  className="form-control"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Shop 14, Main Market..."
                />
              </div>
              <div className="form-group">
                <label className="form-label">Payment Method (Paid Directly to Supplier)</label>
                <select
                  className="form-control"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="cod">Cash on Delivery</option>
                  <option value="upi">UPI Payment (Scan Supplier QR after placing)</option>
                  <option value="pay_later">Pay Later / Credit Purchase</option>
                  <option value="bank_transfer">Bank Transfer (Manual Reference)</option>
                </select>
              </div>
              <div className="form-group full">
                <label className="form-label">Order Notes for Supplier</label>
                <input
                  className="form-control"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery timing or packaging instructions..."
                />
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
