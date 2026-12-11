import { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Printer, ScanBarcode, Search } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, generateIdempotencyKey } from '../utils/formatters';
import { BarcodeView } from '../components/common/BarcodeView';
import { StockStatusBadge } from '../components/common/StatusBadge';

export function BarcodePage() {
  const { currencySymbol } = useAuth();
  const { notifyMutation } = useSync();
  const { toast } = useToast();

  const [scanInput, setScanInput] = useState('');
  const [product, setProduct] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [searching, setSearching] = useState(false);
  const [quickQty, setQuickQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    apiRequest('/api/products?limit=24&status=active')
      .then((res) => setCatalog(res.products || []))
      .catch(() => {});
  }, []);

  const handleLookup = async (valueToLookup = scanInput) => {
    const code = valueToLookup.trim();
    if (!code) {
      toast.warning('Enter or scan a barcode or SKU first.');
      return;
    }
    try {
      setSearching(true);
      const res = await apiRequest(`/api/products/barcode/${encodeURIComponent(code)}`);
      setProduct(res.product);
      toast.success(`Matched: ${res.product.name}`);
    } catch (err) {
      setProduct(null);
      toast.error(err.message);
    } finally {
      setSearching(false);
    }
  };

  const handleQuickStock = async (type) => {
    if (!product) return;
    try {
      setBusy(true);
      const endpoint =
        type === 'stock_in' ? '/api/inventory/stock-in' : '/api/inventory/stock-out';
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: {
          product_id: product.id,
          quantity: Number(quickQty || 1),
          reason: `Barcode scanner quick ${type.replace('_', ' ')}`,
          reference: `SCAN-${product.barcode}`,
          idempotency_key: generateIdempotencyKey(`scan-${type}`),
        },
      });
      setProduct(res.product);
      toast.success(res.message);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Barcode Scanner &amp; Label Center</h1>
          <p className="page-subtitle">
            Scan using a USB/Bluetooth keyboard-wedge barcode scanner or enter a barcode/SKU manually.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
          <Printer size={16} />
          Print Label
        </button>
      </div>

      <div className="card card-body no-print">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup();
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}
        >
          <div className="search-box" style={{ flex: '1 1 320px' }}>
            <ScanBarcode size={18} />
            <input
              ref={inputRef}
              className="form-control mono"
              placeholder="Focus here and scan barcode (e.g. 890100100001) or type SKU..."
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={searching}>
            <Search size={16} />
            {searching ? 'Looking up...' : 'Lookup Product'}
          </button>
        </form>
        <p className="form-help" style={{ marginTop: 10 }}>
          Hardware Note: Standard USB/Bluetooth barcode scanners act as keyboard-wedge devices
          and automatically press Enter after scanning. Browser-only camera scanning requires HTTPS
          permissions and may vary across desktop browsers, so keyboard-wedge + manual input is
          supported universally.
        </p>
      </div>

      {product && (
        <div className="card card-body">
          <div className="grid-2" style={{ alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.35rem' }}>{product.name}</h2>
                <StockStatusBadge quantity={product.quantity} minLevel={product.min_stock_level} />
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                SKU: <strong className="mono">{product.sku}</strong> • Category:{' '}
                <strong>{product.category_name}</strong>
              </div>
              <div style={{ fontSize: '0.95rem' }}>
                Current Stock:{' '}
                <strong className="mono" style={{ fontSize: '1.15rem' }}>
                  {product.quantity} {product.unit}
                </strong>{' '}
                | Selling Price:{' '}
                <strong>{formatCurrency(product.selling_price, currencySymbol)}</strong>
              </div>

              <div
                className="no-print"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  marginTop: 8,
                  alignItems: 'center',
                }}
              >
                <input
                  type="number"
                  min="1"
                  className="form-control"
                  style={{ width: 96 }}
                  value={quickQty}
                  onChange={(e) => setQuickQty(e.target.value)}
                  aria-label="Quick stock quantity"
                />
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={busy}
                  onClick={() => handleQuickStock('stock_in')}
                >
                  <ArrowDownLeft size={16} /> Quick Stock In
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => handleQuickStock('stock_out')}
                >
                  <ArrowUpRight size={16} /> Quick Stock Out
                </button>
              </div>
            </div>

            <BarcodeView value={product.barcode} label={`${product.name} (${product.sku})`} />
          </div>
        </div>
      )}

      <div className="card no-print">
        <div className="card-header">
          <div>
            <h2 className="card-title">Quick Barcode Directory</h2>
            <div className="card-subtitle">Click any product to preview or test its barcode</div>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-3">
            {catalog.slice(0, 9).map((item) => (
              <button
                key={item.id}
                type="button"
                className="card card-interactive"
                style={{ padding: 14, textAlign: 'left', background: 'var(--bg-surface)' }}
                onClick={() => {
                  setScanInput(item.barcode);
                  handleLookup(item.barcode);
                }}
              >
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.name}</div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  {item.barcode} • Qty: {item.quantity}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
