import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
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

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SyncProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedPage>
                      <DashboardPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <ProtectedPage>
                      <ProductsPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/inventory"
                  element={
                    <ProtectedPage>
                      <InventoryPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/categories"
                  element={
                    <ProtectedPage>
                      <CategoriesPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/suppliers"
                  element={
                    <ProtectedPage>
                      <SuppliersPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/purchase-orders"
                  element={
                    <ProtectedPage>
                      <PurchaseOrdersPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/alerts"
                  element={
                    <ProtectedPage>
                      <AlertsPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/barcode"
                  element={
                    <ProtectedPage>
                      <BarcodePage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ProtectedPage>
                      <ReportsPage />
                    </ProtectedPage>
                  }
                />
                <Route
                  path="/audit-logs"
                  element={
                    <ProtectedPage>
                      <AuditLogsPage />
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
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              <ToastContainer />
            </BrowserRouter>
          </SyncProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
