import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { SyncProvider } from './context/SyncContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ToastContainer } from './components/common/ToastContainer';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { PosPage } from './pages/PosPage';
import { BillsPage } from './pages/BillsPage';
import { FinancePage } from './pages/FinancePage';
import { ProductsPage } from './pages/ProductsPage';
import { InventoryPage } from './pages/InventoryPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage';
import { AlertsPage } from './pages/AlertsPage';
import { BarcodePage } from './pages/BarcodePage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { HelpPage } from './pages/HelpPage';
import { SupplierDashboardPage } from './pages/SupplierDashboardPage';
import { SupplierProductsPage } from './pages/SupplierProductsPage';
import { SupplierOrdersPage } from './pages/SupplierOrdersPage';
import {
  SupplierCustomersPage,
  SupplierPaymentsPage,
  SupplierReportsPage,
} from './pages/SupplierExtraPages';

function ProtectedPage({ children, roles, businessType }) {
  return (
    <ProtectedRoute roles={roles} businessType={businessType}>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <SyncProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Shopkeeper & Employee Routes */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedPage businessType="shop">
                        <DashboardPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/pos"
                    element={
                      <ProtectedPage businessType="shop">
                        <PosPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/marketplace"
                    element={
                      <ProtectedPage businessType="shop" roles={['Admin', 'Manager']}>
                        <MarketplacePage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/bills"
                    element={
                      <ProtectedPage businessType="shop">
                        <BillsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/finance"
                    element={
                      <ProtectedPage businessType="shop" roles={['Admin', 'Manager']}>
                        <FinancePage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/products"
                    element={
                      <ProtectedPage businessType="shop">
                        <ProductsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/inventory"
                    element={
                      <ProtectedPage businessType="shop">
                        <InventoryPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/categories"
                    element={
                      <ProtectedPage businessType="shop">
                        <CategoriesPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/suppliers"
                    element={
                      <ProtectedPage businessType="shop">
                        <SuppliersPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/purchase-orders"
                    element={
                      <ProtectedPage businessType="shop">
                        <PurchaseOrdersPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/barcode"
                    element={
                      <ProtectedPage businessType="shop">
                        <BarcodePage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <ProtectedPage businessType="shop">
                        <ReportsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/audit-logs"
                    element={
                      <ProtectedPage businessType="shop">
                        <AuditLogsPage />
                      </ProtectedPage>
                    }
                  />

                  {/* Supplier Portal Routes */}
                  <Route
                    path="/supplier"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierDashboardPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/supplier/products"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierProductsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/supplier/orders"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierOrdersPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/supplier/customers"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierCustomersPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/supplier/payments"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierPaymentsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/supplier/reports"
                    element={
                      <ProtectedPage businessType="supplier">
                        <SupplierReportsPage />
                      </ProtectedPage>
                    }
                  />

                  {/* Shared Authenticated Routes */}
                  <Route
                    path="/alerts"
                    element={
                      <ProtectedPage>
                        <AlertsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <ProtectedPage>
                        <SettingsPage />
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/help"
                    element={
                      <ProtectedPage>
                        <HelpPage />
                      </ProtectedPage>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                <ToastContainer />
              </BrowserRouter>
            </SyncProvider>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
