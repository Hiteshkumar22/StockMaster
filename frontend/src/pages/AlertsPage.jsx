import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/formatters';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

export function AlertsPage() {
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();

  const [alerts, setAlerts] = useState([]);
  const [counts, setCounts] = useState({});
  const [typeFilter, setTypeFilter] = useState('all');
  const [showResolved, setShowResolved] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAlerts = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        type: typeFilter,
        include_resolved: String(showResolved),
      });
      const res = await apiRequest(`/api/alerts?${params.toString()}`);
      setAlerts(res.alerts || []);
      setCounts(res.counts || {});
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, showResolved, toast]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts, syncVersion]);

  const handleMarkRead = async (id) => {
    await apiRequest(`/api/alerts/${id}/read`, { method: 'POST' });
    notifyMutation();
  };

  const handleMarkAll = async () => {
    await apiRequest('/api/alerts/read-all', { method: 'POST' });
    toast.success('All alerts marked as read.');
    notifyMutation();
  };

  const handleRefresh = async () => {
    await apiRequest('/api/alerts/refresh', { method: 'POST' });
    toast.success('Alerts re-evaluated from live stock levels.');
    notifyMutation();
  };

  const tabs = [
    { key: 'all', label: 'All Alerts' },
    { key: 'out_of_stock', label: `Out of Stock (${counts.out_of_stock || 0})` },
    { key: 'low_stock', label: `Low Stock (${counts.low_stock || 0})` },
    { key: 'restock_required', label: `Restock Needed (${counts.restock_required || 0})` },
    { key: 'pending_po', label: `Pending POs (${counts.pending_po || 0})` },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Smart Inventory Alerts</h1>
          <p className="page-subtitle">
            Automated alerts generated when stock drops below thresholds or purchase orders await receipt.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleRefresh}>
            <RefreshCw size={16} />
            Recalculate Alerts
          </button>
          <button type="button" className="btn btn-primary" onClick={handleMarkAll}>
            <CheckCheck size={16} />
            Mark All Read
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`tab-btn ${typeFilter === t.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
            />
            Include resolved alerts
          </label>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={4} />
        ) : alerts.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No active alerts"
            description="Your inventory thresholds and purchase orders are in good shape."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Alert</th>
                  <th>Details</th>
                  <th>Updated</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr
                    key={a.id}
                    style={{
                      background: !a.is_read && !a.is_resolved ? 'var(--primary-soft)' : undefined,
                    }}
                  >
                    <td>
                      <StatusBadge status={a.severity} />
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.title}</div>
                      <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {a.type} {a.is_resolved ? '• Resolved' : ''}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{a.message}</td>
                    <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {formatDateTime(a.updated_at || a.created_at)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        <Link
                          to={a.entity_type === 'purchase_order' ? '/purchase-orders' : '/inventory'}
                          className="btn btn-secondary btn-sm"
                        >
                          {a.entity_type === 'purchase_order' ? 'Open POs' : 'Restock'}
                        </Link>
                        {!a.is_read && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Mark Read"
                            onClick={() => handleMarkRead(a.id)}
                          >
                            <Check size={16} />
                          </button>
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
    </div>
  );
}
