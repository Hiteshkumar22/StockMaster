import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, generateIdempotencyKey } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { UpiQrCard } from '../components/common/UpiQrCard';
import { PrintableReceipt } from '../components/common/PrintableReceipt';
import { PageGuide } from '../components/common/PageGuide';

export function PosPage() {
  const { currencySymbol, business } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [cart, setCart] = useState([]); // [{ product, quantity }]

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState(String(business?.tax_rate ?? 0));
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrPayload, setQrPayload] = useState(null);
  const [completedSale, setCompletedSale] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [idemKey, setIdemKey] = useState(() => generateIdempotencyKey('pos'));
  const barcodeRef = useRef(null);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiRequest('/api/products?status=active&limit=100');
      setProducts(res.products || []);
    } catch (err) {
      toast.error(err.message);
    }
  }, [toast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, syncVersion]);

  const categories = Array.from(new Set(products.map((p) => p.category_name).filter(Boolean))).sort();

  const filteredProducts = products.filter((p) => {
    if (categoryFilter && p.category_name !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q)
    );
  });

  const addProductToCart = (product) => {
    if (product.quantity <= 0) {
      toast.error(`${product.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          toast.warning(`Only ${product.quantity} unit(s) of ${product.name} in stock.`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleBarcodeScan = async (e) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    const localMatch = products.find(
      (p) => p.barcode === code || p.sku.toUpperCase() === code.toUpperCase()
    );
    if (localMatch) {
      addProductToCart(localMatch);
      setBarcodeInput('');
      return;
    }
    try {
      const res = await apiRequest(`/api/products/barcode/${encodeURIComponent(code)}`);
      addProductToCart(res.product);
      setBarcodeInput('');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const updateQty = (prodId, nextQty) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== prodId) return c;
          if (nextQty > c.product.quantity) {
            toast.warning(`Maximum available stock is ${c.product.quantity}.`);
            return c;
          }
          return { ...c, quantity: Math.max(0, nextQty) };
        })
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = cart.reduce(
    (sum, c) => sum + c.quantity * Number(c.product.selling_price || 0),
    0
  );
  const discNum = Math.min(subtotal, Math.max(0, Number(discount || 0)));
  const taxable = Math.max(0, subtotal - discNum);
  const taxNum = Number(taxRate || 0) > 0 ? Number(((taxable * Number(taxRate)) / 100).toFixed(2)) : 0;
  const grandTotal = Number((taxable + taxNum).toFixed(2));
  const cashNum = cashReceived === '' ? grandTotal : Number(cashReceived);
  const changeReturn = paymentMethod === 'cash' ? Math.max(0, Number((cashNum - grandTotal).toFixed(2))) : 0;

  const openUpiQr = async () => {
    if (grandTotal <= 0) {
      toast.warning('Add products to cart first.');
      return;
    }
    try {
      const res = await apiRequest('/api/pos/upi-qr-payload', {
        method: 'POST',
        body: { amount: grandTotal, reference: 'POS-SALE' },
      });
      setQrPayload(res);
      setPaymentConfirmed(false);
      setQrModalOpen(true);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const submitSale = async (confirmedOverride = paymentConfirmed) => {
    if (cart.length === 0) {
      toast.warning('Customer cart is empty.');
      return;
    }
    if (paymentMethod === 'cash' && cashNum < grandTotal) {
      toast.error('Cash received cannot be less than total bill amount.');
      return;
    }
    if ((paymentMethod === 'upi' || paymentMethod === 'card') && !confirmedOverride) {
      if (paymentMethod === 'upi') {
        openUpiQr();
      } else {
        toast.warning('Please confirm that the external card terminal approved the payment.');
      }
      return;
    }

    try {
      setSubmitting(true);
      const res = await apiRequest('/api/pos/sales', {
        method: 'POST',
        body: {
          items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
          discount: discNum,
          tax_rate: Number(taxRate || 0),
          payment_method: paymentMethod,
          payment_confirmed: confirmedOverride,
          cash_received: paymentMethod === 'cash' ? cashNum : grandTotal,
          payment_reference: paymentReference.trim(),
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          idempotency_key: idemKey,
        },
      });
      toast.success(res.message);
      setCompletedSale(res.sale);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscount('0');
      setCashReceived('');
      setPaymentReference('');
      setPaymentConfirmed(false);
      setQrModalOpen(false);
      setIdemKey(generateIdempotencyKey('pos'));
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Sell Products — Billing Counter (POS)</h1>
          <p className="page-subtitle">
            Fast daily billing for walk-in customers. Customers do not need any StockMaster account.
          </p>
        </div>
      </div>

      <div className="no-print">
        <PageGuide
          purpose="Bill walk-in shop customers quickly using Cash, your shop's direct UPI QR code, or external Card terminal."
          who="Shop Owners, Managers, and Shop Employees."
          actionHint="Click or scan products to add them to the cart, collect payment directly, then click Complete Sale."
          resultHint="Inventory decreases automatically, profit updates immediately, and a printable thermal/A4 bill opens."
          nextStepLabel="View Past Bills"
          nextStepTo="/bills"
        />
      </div>

      <div className="pos-layout no-print">
        {/* Left: Product Selection & Barcode Scanner */}
        <div className="card card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <form onSubmit={handleBarcodeScan} className="search-box">
              <ScanBarcode size={16} />
              <input
                ref={barcodeRef}
                className="form-control mono"
                placeholder="Scan barcode & press Enter..."
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
              />
            </form>
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                className="form-control"
                placeholder="Search product name or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className={`tab-btn ${categoryFilter === '' ? 'active' : ''}`}
              onClick={() => setCategoryFilter('')}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`tab-btn ${categoryFilter === cat ? 'active' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="pos-catalog-grid">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                className="pos-item-card"
                disabled={p.quantity <= 0}
                onClick={() => addProductToCart(p)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={p.image_url || '/products/grocery.svg'}
                    alt={p.name}
                    className="product-thumb-sm"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.25 }}>
                      {p.name}
                    </div>
                    <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {p.sku}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <strong style={{ color: 'var(--primary-text)', fontSize: '0.96rem' }}>
                    {formatCurrency(p.selling_price, currencySymbol)}
                  </strong>
                  <span
                    className={`badge ${
                      p.quantity <= 0
                        ? 'badge-danger'
                        : p.quantity <= p.min_stock_level
                        ? 'badge-warning'
                        : 'badge-success'
                    }`}
                  >
                    {p.quantity} left
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Customer Cart & Direct Payment Panel */}
        <div
          className="card card-body"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShoppingCart size={18} /> Current Customer Bill ({cart.reduce((s, c) => s + c.quantity, 0)})
            </h2>
            {cart.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCart([])}>
                Clear Cart
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', border: '1px dashed var(--border-strong)', borderRadius: 'var(--radius-md)' }}>
              Click any product on the left or scan a barcode to start billing.
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                minHeight: 72,
                maxHeight: 280,
                overflowY: 'auto',
                paddingRight: 2,
              }}
            >
              {cart.map((c) => (
                <div
                  key={c.product.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{c.product.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {formatCurrency(c.product.selling_price, currencySymbol)} each
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      style={{ width: 28, height: 28 }}
                      onClick={() => updateQty(c.product.id, c.quantity - 1)}
                    >
                      <Minus size={13} />
                    </button>
                    <span className="mono" style={{ minWidth: 26, textAlign: 'center', fontWeight: 700 }}>
                      {c.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      style={{ width: 28, height: 28 }}
                      onClick={() => updateQty(c.product.id, c.quantity + 1)}
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ width: 28, height: 28, color: 'var(--danger-text)' }}
                      onClick={() => updateQty(c.product.id, 0)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <strong className="tabular" style={{ minWidth: 66, textAlign: 'right', fontSize: '0.88rem' }}>
                    {formatCurrency(c.quantity * c.product.selling_price, currencySymbol)}
                  </strong>
                </div>
              ))}
            </div>
          )}

          {/* Optional Customer Details */}
          <div className="form-grid" style={{ gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Customer Name (Optional)</label>
              <input
                className="form-control"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone (Optional)</label>
              <input
                className="form-control"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 ..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Discount ({currencySymbol})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="form-control"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Tax (%)</label>
              <input
                type="number"
                min="0"
                step="0.1"
                className="form-control"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
              />
            </div>
          </div>

          {/* Totals Box */}
          <div style={{ padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span className="tabular">{formatCurrency(subtotal, currencySymbol)}</span>
            </div>
            {discNum > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success-text)' }}>
                <span>Discount</span>
                <span className="tabular">-{formatCurrency(discNum, currencySymbol)}</span>
              </div>
            )}
            {taxNum > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Tax ({taxRate}%)</span>
                <span className="tabular">{formatCurrency(taxNum, currencySymbol)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 800, paddingTop: 6, borderTop: '1px solid var(--border-color)' }}>
              <span>Total Payable</span>
              <span className="tabular" style={{ color: 'var(--primary-text)' }}>
                {formatCurrency(grandTotal, currencySymbol)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
              Customer Pays Shopkeeper Directly Via:
            </label>
            <div className="role-grid">
              {[
                { key: 'cash', label: 'Cash', icon: Banknote },
                { key: 'upi', label: 'Shop UPI QR', icon: QrCode },
                { key: 'card', label: 'Card POS', icon: CreditCard },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    type="button"
                    className={`role-choice ${paymentMethod === m.key ? 'selected' : ''}`}
                    style={{ alignItems: 'center', textAlign: 'center' }}
                    onClick={() => {
                      setPaymentMethod(m.key);
                      setPaymentConfirmed(false);
                    }}
                  >
                    <Icon size={17} />
                    <strong style={{ fontSize: '0.84rem' }}>{m.label}</strong>
                  </button>
                );
              })}
            </div>
          </div>

          {paymentMethod === 'cash' && (
            <div className="form-grid" style={{ gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Cash Received ({currencySymbol})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-control"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={String(grandTotal)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Change to Return</label>
                <div className="form-control mono" style={{ background: 'var(--success-soft)', color: 'var(--success-text)', fontWeight: 700 }}>
                  {formatCurrency(changeReturn, currencySymbol)}
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'upi' && (
            <div className="alert-banner info" style={{ marginBottom: 0, fontSize: '0.82rem' }}>
              <span>Click <strong>Show UPI QR &amp; Collect</strong> to display your shop’s QR code. Verify payment in your app before confirming.</span>
            </div>
          )}

          {paymentMethod === 'card' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="form-control"
                placeholder="External Card Terminal Slip / Ref # (optional)"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={paymentConfirmed}
                  onChange={(e) => setPaymentConfirmed(e.target.checked)}
                />
                I confirm card payment succeeded on our external card machine
              </label>
            </div>
          )}

          {paymentMethod === 'upi' ? (
            <button
              type="button"
              className="btn btn-success btn-lg"
              disabled={cart.length === 0 || submitting}
              onClick={openUpiQr}
            >
              <QrCode size={18} />
              Show UPI QR &amp; Collect {formatCurrency(grandTotal, currencySymbol)}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-success btn-lg"
              disabled={cart.length === 0 || submitting}
              onClick={() => submitSale(paymentMethod === 'cash' ? true : paymentConfirmed)}
            >
              <CheckCircle2 size={18} />
              {submitting ? 'Completing Sale...' : 'Complete Sale & Print Bill'}
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Shop UPI QR Modal */}
      <Modal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="Customer UPI Payment"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setQrModalOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-success"
              disabled={submitting}
              onClick={() => submitSale(true)}
            >
              <CheckCircle2 size={16} />
              {submitting ? 'Completing...' : 'Payment Received — Complete Sale'}
            </button>
          </>
        }
      >
        {qrPayload && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <UpiQrCard
              upiUri={qrPayload.upi_uri}
              upiId={qrPayload.upi_id}
              recipientName={qrPayload.shop_name}
              amount={qrPayload.amount}
              isSimulatedDemo={qrPayload.is_simulated_demo}
              notice={qrPayload.notice}
            />
            <div className="form-group">
              <label className="form-label">UPI Transaction Ref (Optional)</label>
              <input
                className="form-control mono"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. UTR / last 4 digits"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Auto-Opened Printable Receipt Modal */}
      <Modal
        isOpen={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title={`Bill Generated — ${completedSale?.bill_number || ''}`}
        size="lg"
      >
        <PrintableReceipt sale={completedSale} currencySymbol={currencySymbol} />
      </Modal>
    </div>
  );
}
