import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  Tags,
  Truck,
  ClipboardList,
  Bell,
  ScanBarcode,
  BarChart3,
  History,
  Settings,
  LogOut,
  Box,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';

export function Sidebar({ isOpen, onClose }) {
  const { user, business, logout } = useAuth();
  const { unreadAlerts } = useSync();

  const navGroups = [
    {
      label: 'Overview',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/alerts', label: 'Smart Alerts', icon: Bell, badge: unreadAlerts },
      ],
    },
    {
      label: 'Catalog & Stock',
      items: [
        { to: '/products', label: 'Products', icon: Package },
        { to: '/inventory', label: 'Inventory', icon: ArrowLeftRight },
        { to: '/categories', label: 'Categories', icon: Tags },
        { to: '/barcode', label: 'Barcode Center', icon: ScanBarcode },
      ],
    },
    {
      label: 'Supply Chain',
      items: [
        { to: '/suppliers', label: 'Suppliers', icon: Truck },
        { to: '/purchase-orders', label: 'Purchase Orders', icon: ClipboardList },
      ],
    },
    {
      label: 'Insights & Admin',
      items: [
        { to: '/reports', label: 'Reports & Export', icon: BarChart3 },
        { to: '/audit-logs', label: 'Audit Logs', icon: History },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">
      <div className="sidebar-brand">
        <NavLink to="/dashboard" className="brand-mark" onClick={onClose}>
          <div className="brand-icon">
            <Box size={19} />
          </div>
          <div>
            <div>StockMaster</div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 500 }}>
              {business?.name || 'Cloud Inventory'}
            </div>
          </div>
        </NavLink>
        <button
          type="button"
          className="btn btn-ghost btn-icon mobile-menu-btn"
          style={{ color: '#cbd5e1' }}
          onClick={onClose}
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="sidebar-nav">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="nav-section-label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                  {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#ffffff',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {user?.name}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
            {user?.role} {business?.is_demo ? '• Demo' : ''}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          style={{ color: '#cbd5e1' }}
          onClick={logout}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut size={17} />
        </button>
      </div>
    </aside>
  );
}
