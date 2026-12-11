import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, FileText, Printer } from 'lucide-react';
import { apiRequest, downloadFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { exportReportToPdf } from '../utils/pdfExport';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { BarChart } from '../components/charts/BarChart';
import { AreaLineChart } from '../components/charts/AreaLineChart';

const REPORT_OPTIONS = [
  { key: 'inventory', label: 'Inventory Report' },
  { key: 'products', label: 'Product Report' },
  { key: 'stock_in', label: 'Stock-In Report' },
  { key: 'stock_out', label: 'Stock-Out Report' },
  { key: 'suppliers', label: 'Supplier Report' },
  { key: 'low_stock', label: 'Low-Stock Report' },
  { key: 'valuation', label: 'Valuation Report' },
  { key: 'date_wise', label: 'Date-Wise Report' },
  { key: 'category_wise', label: 'Category-Wise Report' },
];

export function ReportsPage() {
  const { business } = useAuth();
  const { toast } = useToast();

  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgoStr = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const [reportType, setReportType] = useState('inventory');
  const [startDate, setStartDate] = useState(thirtyDaysAgoStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/api/categories')
      .then((res) => setCategories(res.categories || []))
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        type: reportType,
        start_date: startDate,
        end_date: endDate,
      });
      if (categoryId) params.set('category_id', categoryId);

      const res = await apiRequest(`/api/reports?${params.toString()}`);
      setReport(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [reportType, startDate, endDate, categoryId, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams({
        type: reportType,
        start_date: startDate,
        end_date: endDate,
      });
      if (categoryId) params.set('category_id', categoryId);
      await downloadFile(
        `/api/reports/export/csv?${params.toString()}`,
        `stockmaster_${reportType}_report.csv`
      );
      toast.success('CSV report downloaded.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    exportReportToPdf(report, business?.name || 'StockMaster');
    toast.success('PDF report exported.');
  };

  const buildChartData = () => {
    if (!report?.rows?.length) return null;
    if (reportType === 'date_wise') {
      const sorted = [...report.rows].reverse().slice(-14);
      return (
        <BarChart
          data={sorted}
          labelKey="date"
          series={[
            { key: 'stock_in_units', name: 'Stock In', color: '#059669' },
            { key: 'stock_out_units', name: 'Stock Out', color: '#2563eb' },
          ]}
        />
      );
    }
    if (reportType === 'category_wise') {
      return (
        <AreaLineChart
          data={report.rows}
          labelKey="category"
          valueKey="cost_value"
          formatValue={(v) => `${business?.currency_symbol || '₹'}${Number(v).toLocaleString()}`}
        />
      );
    }
    if (reportType === 'valuation' || reportType === 'inventory' || reportType === 'products') {
      const top = [...report.rows].slice(0, 8);
      const valKey = reportType === 'valuation' ? 'cost_valuation' : 'stock_value';
      return (
        <AreaLineChart
          data={top}
          labelKey="sku"
          valueKey={valKey}
          formatValue={(v) => `${business?.currency_symbol || '₹'}${Number(v).toLocaleString()}`}
        />
      );
    }
    return null;
  };

  const chartNode = buildChartData();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Reports &amp; Analytics</h1>
          <p className="page-subtitle">
            Generate real-time operational and valuation reports with CSV, PDF, and Print export.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} />
            Print
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <Download size={16} />
            Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExportPdf}>
            <FileText size={16} />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card card-body no-print">
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          <div className="form-group">
            <label className="form-label">Report Type</label>
            <select
              className="form-control"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Start Date</label>
            <input
              type="date"
              className="form-control"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">End Date</label>
            <input
              type="date"
              className="form-control"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Category Filter</label>
            <select
              className="form-control"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary Metrics */}
      {report?.summary && (
        <div className="grid-3">
          {Object.entries(report.summary).map(([key, value]) => (
            <div key={key} className="card kpi-card">
              <span className="kpi-label" style={{ textTransform: 'capitalize' }}>
                {key.replace(/_/g, ' ')}
              </span>
              <div className="kpi-value">{String(value)}</div>
            </div>
          ))}
        </div>
      )}

      {chartNode && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{report?.title} — Visual Breakdown</h2>
          </div>
          <div className="card-body">{chartNode}</div>
        </div>
      )}

      {/* Report Data Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{report?.title || 'Report Output'}</h2>
            <div className="card-subtitle">
              Period: {startDate} to {endDate}
            </div>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : !report?.rows?.length ? (
          <EmptyState
            icon={BarChart3}
            title="No records for this report period"
            description="Try widening the date range or selecting a different report type."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {report.columns.map((col) => (
                    <th key={col}>{col.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, idx) => (
                  <tr key={idx}>
                    {report.columns.map((col) => (
                      <td key={col} className={typeof row[col] === 'number' ? 'mono' : undefined}>
                        {String(row[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
