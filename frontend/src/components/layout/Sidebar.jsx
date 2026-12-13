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
  ShoppingBag,
  ShoppingCart,
  Receipt,
  TrendingUp,
  HelpCircle,
  Wallet,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { useLanguage } from '../../context/LanguageContext';

export function Sidebar({ isOpen, onClose }) {
  const { user, business, isSupplier, hasRole, logout } = useAuth();
  const { unreadAlerts } = useSync();
  const { t } = useLanguage();
  const isManagerOrAdmin = hasRole('Admin', 'Manager');

  const shopNavGroups = [
    {
      label: 'Daily Counter',
      items: [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/pos', label: t('sellProducts'), icon: ShoppingCart },
        ...(isManagerOrAdmin
          ? [{ to: '/marketplace', label: t('buyProducts'), icon: ShoppingBag }]
          : []),
      ],
    },
    {
      label: 'Orders & Stock',
      items: [
        { to: '/purchase-orders', label: t('myOrders'), icon: ClipboardList },
        { to: '/inventory', label: t('myStock'), icon: ArrowLeftRight },
        { to: '/products', label: t('myProducts'), icon: Package },
        { to: '/suppliers', label: t('mySuppliers'), icon: Truck },
        { to: '/categories', label: t('categories'), icon: Tags },
        { to: '/barcode', label: t('barcode'), icon: ScanBarcode },
      ],
    },
    {
      label: 'Bills, Profit & Alerts',
      items: [
        { to: '/bills', label: t('customerBills'), icon: Receipt },
        ...(isManagerOrAdmin
          ? [{ to: '/finance', label: t('salesProfit'), icon: TrendingUp }]
          : []),
        { to: '/alerts', label: t('alerts'), icon: Bell, badge: unreadAlerts },
        { to: '/reports', label: t('reports'), icon: BarChart3 },
      ],
    },
    {
      label: 'Store & Help',
      items: [
        { to: '/audit-logs', label: t('auditLogs'), icon: History },
        { to: '/settings', label: t('settings'), icon: Settings },
        { to: '/help', label: t('help'), icon: HelpCircle },
      ],
    },
  ];

  const supplierNavGroups = [
    {
      label: 'Supplier Portal',
      items: [
        { to: '/supplier', label: t('supDashboard'), icon: LayoutDashboard },
        { to: '/supplier/products', label: t('supProducts'), icon: Package },
        { to: '/supplier/orders', label: t('supOrders'), icon: ClipboardList },
      ],
    },
    {
      label: 'Buyers & Payments',
      items: [
        { to: '/supplier/customers', label: t('supCustomers'), icon: Users },
        { to: '/supplier/payments', label: t('supPayments'), icon: Wallet },
        { to: '/supplier/reports', label: t('supReports'), icon: BarChart3 },
        { to: '/alerts', label: t('alerts'), icon: Bell, badge: unreadAlerts },
      ],
    },
    {
      label: 'Account & Help',
      items: [
        { to: '/settings', label: t('settings'), icon: Settings },
        { to: '/help', label: t('help'), icon: HelpCircle },
      ],
    },
  ];

  const navGroups = isSupplier ? supplierNavGroups : shopNavGroups;

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">
      <div className="sidebar-brand">
        <NavLink
          to={isSupplier ? '/supplier' : '/dashboard'}
          className="brand-mark"
          onClick={onClose}
        >
          <div className="brand-icon">
            <Box size={19} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div>StockMaster</div>
            <div
              style={{
                fontSize: '0.68rem',
                color: '#94a3b8',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {business?.name || t('brandSub')}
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
                  end={item.to === '/supplier'}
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
            {isSupplier ? 'Supplier' : user?.account_label || user?.role}
            {business?.is_demo ? ' • Demo' : ''}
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
