import { useCallback, useEffect, useState } from 'react';
import { Printer, Receipt, Search } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { PrintableReceipt } from '../components/common/PrintableReceipt';
import { PageGuide } from '../components/common/PageGuide';

export function BillsPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const { toast } = useToast();

  const [sales, setSales] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [method, setMethod] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedBill, setSelectedBill] = useState(null);

  const loadBills = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        payment_method: method,
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await apiRequest(`/api/pos/sales?${params.toString()}`);
      setSales(res.sales || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, method, debouncedSearch, toast]);

  useEffect(() => {
    loadBills();
  }, [loadBills, syncVersion]);

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Customer Bills &amp; Sales History</h1>
          <p className="page-subtitle">
            Review every completed POS receipt and safely reprint bills without affecting stock.
          </p>
        </div>
      </div>

      <div className="no-print">
        <PageGuide
          purpose="Stores every customer bill generated at the POS counter so you can inspect or reprint receipts anytime."
          who="Shop Owners, Managers, and Employees."
          actionHint="Click Reprint Bill on any row to open the thermal/A4 receipt view."
          resultHint="Reprinting a saved bill is read-only—it never deducts stock again or creates a duplicate sale."
          nextStepLabel="Sales & Profit"
          nextStepTo="/finance"
        />
      </div>

      <div className="card no-print">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search bill number, customer name, phone, or cashier..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="form-control filter-select"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payment Methods</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : sales.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No customer bills yet"
            description="Complete a sale on the Billing Counter (POS) to generate your first customer receipt."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bill #</th>
                    <th>Date &amp; Time</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Total Amount</th>
                    <th>Payment</th>
                    <th>Cashier</th>
                    <th style={{ textAlign: 'right' }}>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {s.bill_number}
                      </td>
                      <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {formatDateTime(s.created_at)}
                      </td>
                      <td>{s.customer_name || 'Walk-in Customer'}</td>
                      <td>{s.items?.length || 0} item(s)</td>
                      <td className="tabular" style={{ fontWeight: 700 }}>
                        {formatCurrency(s.total_amount, currencySymbol)}
                      </td>
                      <td>
                        <StatusBadge status={s.payment_status} />
                      </td>
                      <td>{s.cashier_name}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedBill(s)}
                        >
                          <Printer size={14} /> Reprint Bill
                        </button>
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

      <Modal
        isOpen={Boolean(selectedBill)}
        onClose={() => setSelectedBill(null)}
        title={`Reprint Customer Bill — ${selectedBill?.bill_number || ''}`}
        size="lg"
      >
        <PrintableReceipt sale={selectedBill} currencySymbol={currencySymbol} isReprint />
      </Modal>
    </div>
  );
}
