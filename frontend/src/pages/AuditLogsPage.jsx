import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatDateTime } from '../utils/formatters';
import { Pagination } from '../components/common/Pagination';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

export function AuditLogsPage() {
  const { syncVersion } = useSync();
  const { toast } = useToast();

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [entityType, setEntityType] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        entity_type: entityType,
      });
      if (debouncedSearch) params.set('search', debouncedSearch);

      const res = await apiRequest(`/api/audit-logs?${params.toString()}`);
      setLogs(res.logs || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, entityType, debouncedSearch, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, syncVersion]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity &amp; Audit Logs</h1>
          <p className="page-subtitle">
            Immutable operational log of product updates, stock movements, purchase orders, and user activity.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search user, action, or event summary..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="form-control filter-select"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Entities</option>
            <option value="product">Products</option>
            <option value="purchase_order">Purchase Orders</option>
            <option value="category">Categories</option>
            <option value="supplier">Suppliers</option>
            <option value="user">Users &amp; Auth</option>
            <option value="settings">Settings</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit events found"
            description="Activity logs will appear here as users interact with the workspace."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Summary</th>
                    <th>Responsible User</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {formatDateTime(log.created_at)}
                      </td>
                      <td>
                        <span className="badge badge-neutral mono">{log.action}</span>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{log.entity_type}</td>
                      <td>{log.summary}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{log.user_name}</div>
                        <StatusBadge status={log.user_role} />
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
    </div>
  );
}
