import { useState } from 'react';
import { Languages, Menu, Moon, RefreshCw, RotateCcw, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSync } from '../../context/SyncContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatRelativeTime } from '../../utils/formatters';
import { NotificationPanel } from './NotificationPanel';
import { Sidebar } from './Sidebar';

export function AppLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { business, user, isSupplier, resetDemo, hasRole } = useAuth();
  const { lang, toggleLang } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isSyncing, lastSyncedAt, checkSync, notifyMutation } = useSync();
  const { toast } = useToast();
  const [resetting, setResetting] = useState(false);

  const handleResetDemo = async () => {
    try {
      setResetting(true);
      await resetDemo();
      notifyMutation();
      toast.success('Demo workspaces restored to clean initial sample data.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="app-shell">
      <div
        className={`mobile-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>

            <div className="sync-pill" title="Automatic serverless polling keeps data fresh">
              <span className="sync-dot" />
              <span>
                Live Sync • {lastSyncedAt ? formatRelativeTime(lastSyncedAt) : 'Connected'}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleLang}
              title="Switch navigation language (English / Hindi)"
            >
              <Languages size={14} />
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>

            {business?.is_demo && hasRole('Admin') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResetDemo}
                disabled={resetting}
                title="Reset isolated demo data"
              >
                <RotateCcw size={14} className={resetting ? 'spin' : ''} />
                Reset Demo
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() => checkSync(true)}
              title="Refresh data now"
              aria-label="Refresh data"
            >
              <RefreshCw size={16} className={isSyncing ? 'spin' : ''} />
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <NotificationPanel />
          </div>
        </header>

        <main className="page-content animate-in">
          {business?.is_demo && (
            <div className="alert-banner info no-print">
              <span>
                <strong>Isolated Demo {isSupplier ? 'Supplier' : 'Shop'} Account:</strong>{' '}
                Exploring <em>{business.name}</em> as <strong>{user?.account_label || user?.role}</strong>.
                Demo payments use simulated non-payable QR codes and never touch real user accounts.
              </span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
