import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { PageSkeleton } from '../components/common/Skeleton';
import { DonutChart } from '../components/charts/DonutChart';
import { PageGuide, TermHint } from '../components/common/PageGuide';

const EXPENSE_CATS = [
  'Electricity',
  'Shop Rent',
  'Transportation',
  'Employee Salary',
  'Maintenance',
  'Other',
];

export function FinancePage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const isAdmin = hasRole('Admin');

  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Electricity',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const loadFinance = useCallback(async () => {
    try {
      setLoading(true);
      const [sumRes, expRes] = await Promise.all([
        apiRequest('/api/finance/summary'),
        apiRequest('/api/finance/expenses'),
      ]);
      setSummary(sumRes);
      setExpenses(expRes.expenses || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance, syncVersion]);

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/finance/expenses', {
        method: 'POST',
        body: { ...form, amount: Number(form.amount) },
      });
      toast.success('Business expense recorded.');
      setModalOpen(false);
      setForm({
        title: '',
        category: 'Electricity',
        amount: '',
        expense_date: new Date().toISOString().slice(0, 10),
        notes: '',
      });
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (id) => {
    try {
      await apiRequest(`/api/finance/expenses/${id}`, { method: 'DELETE' });
      toast.success('Expense removed.');
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <PageSkeleton />;
  const m = summary?.metrics || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Sales, Expenses &amp; Profit</h1>
          <p className="page-subtitle">
            Gross Profit = Sales Revenue − <TermHint term="COGS" /> | Estimated Net Profit = Gross Profit − Expenses
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={16} /> Record Expense
        </button>
      </div>

      <PageGuide
        purpose="Calculates your shop's true Gross Profit and Estimated Net Profit using historical item cost prices frozen at sale time."
        who="Shop Owners and Managers."
        actionHint="Record shop expenses (electricity, rent, salary, transport) to calculate estimated net profit."
        resultHint="Changing a product's price today will never alter past bills or historical profit numbers."
      />

      <div className="grid-4">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Today / Week / Month Sales</span>
            <div className="kpi-icon success"><IndianRupee size={18} /></div>
          </div>
          <div className="kpi-value">{formatCurrency(m.today_sales, currencySymbol)}</div>
          <div className="kpi-meta">
            Week: {formatCurrency(m.weekly_sales, currencySymbol)} • Month: {formatCurrency(m.monthly_sales, currencySymbol)}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Revenue &amp; COGS</span>
            <div className="kpi-icon primary"><TrendingUp size={18} /></div>
          </div>
          <div className="kpi-value">{formatCurrency(m.total_revenue, currencySymbol)}</div>
          <div className="kpi-meta">COGS: {formatCurrency(m.total_cogs, currencySymbol)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Gross Profit &amp; Expenses</span>
            <div className="kpi-icon warning"><TrendingDown size={18} /></div>
          </div>
          <div className="kpi-value">{formatCurrency(m.gross_profit, currencySymbol)}</div>
          <div className="kpi-meta">Recorded Expenses: {formatCurrency(m.total_expenses, currencySymbol)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Estimated Net Profit</span>
            <div className="kpi-icon info"><Wallet size={18} /></div>
          </div>
          <div className="kpi-value" style={{ color: m.estimated_net_profit >= 0 ? 'var(--success-text)' : 'var(--danger-text)' }}>
            {formatCurrency(m.estimated_net_profit, currencySymbol)}
          </div>
          <div className="kpi-meta">Pending Supplier Payables: {formatCurrency(m.pending_supplier_payments, currencySymbol)}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Sales by Payment Method</h2>
          </div>
          <div className="card-body">
            <DonutChart
              data={summary?.payment_breakdown || []}
              labelKey="label"
              valueKey="value"
              centerLabel="Revenue"
              formatValue={(v) => formatCurrency(v, currencySymbol)}
            />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Best-Selling vs Low-Selling Products</h2>
          </div>
          <div className="card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <strong style={{ fontSize: '0.84rem', color: 'var(--success-text)' }}>Top Sellers</strong>
              <ul style={{ paddingLeft: 16, fontSize: '0.83rem', marginTop: 6 }}>
                {(summary?.best_selling || []).map((p) => (
                  <li key={p.product_id}>
                    {p.name} ({p.units_sold} sold)
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <strong style={{ fontSize: '0.84rem', color: 'var(--warning-text)' }}>Slow Movers</strong>
              <ul style={{ paddingLeft: 16, fontSize: '0.83rem', marginTop: 6 }}>
                {(summary?.low_selling || []).map((p) => (
                  <li key={p.product_id}>
                    {p.name} ({p.units_sold} sold)
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recorded Shop Expenses</h2>
            <div className="card-subtitle">Rent, electricity, transportation, and salaries</div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Amount</th>
                <th>Recorded By</th>
                {isAdmin && <th style={{ textAlign: 'right' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="mono">{ex.expense_date}</td>
                    <td><span className="badge badge-neutral">{ex.category}</span></td>
                    <td>{ex.title}</td>
                    <td className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(ex.amount, currencySymbol)}</td>
                    <td>{ex.recorded_by?.name}</td>
                    {isAdmin && (
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          style={{ color: 'var(--danger-text)' }}
                          onClick={() => handleDeleteExpense(ex.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Business Expense"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="exp-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </>
        }
      >
        <form id="exp-form" onSubmit={handleSaveExpense} className="form-grid">
          <div className="form-group full">
            <label className="form-label">Expense Title<span className="form-required">*</span></label>
            <input
              className="form-control"
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Monthly Shop Rent"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select
              className="form-control"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {EXPENSE_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Amount ({currencySymbol})<span className="form-required">*</span></label>
            <input
              type="number"
              min="1"
              step="0.01"
              required
              className="form-control"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Date</label>
            <input
              type="date"
              className="form-control"
              value={form.expense_date}
              onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Notes</label>
            <input
              className="form-control"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
