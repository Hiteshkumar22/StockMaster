import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import { useSync } from '../../context/SyncContext';
import { formatRelativeTime } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';

export function NotificationPanel() {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);
  const { unreadAlerts, syncVersion, checkSync } = useSync();
  const wrapperRef = useRef(null);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const data = await apiRequest('/api/alerts');
      setAlerts(data.alerts || []);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadAlerts();
    }
  }, [open, syncVersion]);

  const handleMarkAllRead = async () => {
    await apiRequest('/api/alerts/read-all', { method: 'POST' });
    await loadAlerts();
    checkSync();
  };

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="btn btn-secondary btn-icon"
        style={{ position: 'relative' }}
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle notifications"
      >
        <Bell size={17} />
        {unreadAlerts > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              minWidth: 18,
              height: 18,
              borderRadius: '9999px',
              background: 'var(--danger)',
              color: '#fff',
              fontSize: '0.68rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
            }}
          >
            {unreadAlerts}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <strong style={{ fontSize: '0.9rem' }}>Smart Alerts</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={14} />
              Mark all read
            </button>
          </div>

          <div className="notif-list">
            {loading ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading alerts...
              </div>
            ) : alerts.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                All inventory thresholds are healthy.
              </div>
            ) : (
              alerts.slice(0, 8).map((a) => (
                <div key={a.id} className={`notif-item ${!a.is_read ? 'unread' : ''}`}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <strong style={{ fontSize: '0.83rem' }}>{a.title}</strong>
                      <StatusBadge status={a.severity} />
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                      {a.message}
                    </p>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {formatRelativeTime(a.updated_at || a.created_at)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            style={{
              padding: '10px 16px',
              borderTop: '1px solid var(--border-color)',
              textAlign: 'center',
              background: 'var(--bg-subtle)',
            }}
          >
            <Link
              to="/alerts"
              onClick={() => setOpen(false)}
              style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary-text)' }}
            >
              Open Alerts Center →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
