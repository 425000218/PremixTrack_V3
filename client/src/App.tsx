// Khung giao diện: chưa đăng nhập → trang đăng nhập (ở mọi đường dẫn); đã đăng nhập → khung có menu theo quyền và các màn hình.
// Access token chỉ trong bộ nhớ; F5 thì khôi phục phiên bằng cookie refresh HttpOnly (Q-012) nên không phải đăng nhập lại.
// Sau khi đăng nhập hoặc khôi phục, router hiện đúng đường dẫn đang mở.
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { can } from './auth/authApi';
import { LoginPage } from './auth/LoginPage';
import { CatalogPage } from './catalog/CatalogPage';
import { DashboardPage } from './dashboard/DashboardPage';
import { DeliveryPlanPage } from './delivery-plans/DeliveryPlanPage';
import { HomePage } from './home/HomePage';
import { useI18n } from './i18n';
import { ImportPage } from './imports/ImportPage';
import { AppLayout } from './layout/AppLayout';
import { NotFoundPage, RequirePermission } from './layout/RouteGuards';
import { PositionDetailPage } from './position/PositionDetailPage';
import { PositionPage } from './position/PositionPage';
import { BlocksPage } from './blocks/BlocksPage';
import { PurchaseRequestsPage } from './purchase-requests/PurchaseRequestsPage';
import { TransferDetailPage } from './transfers/TransferDetailPage';
import { TransferListPage } from './transfers/TransferListPage';
import { UsersPage } from './users/UsersPage';
import { AuditPage } from './audit/AuditPage';
import { RolesPage } from './roles/RolesPage';

// Trang Báo cáo tải riêng (AC-RPT-00.11): Recharts chỉ nằm trong phần tải của trang này, không vào gói đăng nhập, Tổng quan.
const ReportsPage = lazy(() => import('./reports/ReportsPage'));

/** Trang chủ: Bảng điều khiển cho người có dashboard.view; không có thì trang thông tin tài khoản. */
function IndexPage() {
  const { user } = useAuth();
  return can(user, 'dashboard.view') ? <DashboardPage /> : <HomePage />;
}

/** Khung chờ khi đang tải phần riêng của trang Báo cáo. */
function ReportsLoading() {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="text-sm text-fg-muted">
      {t.reports.page.loading}
    </div>
  );
}

function Shell() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  // Đang khôi phục phiên: chưa biết có đăng nhập hay chưa, nên không nháy trang đăng nhập.
  if (loading) {
    return (
      <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center text-sm text-fg-muted">
        {t.auth.sessionChecking}
      </div>
    );
  }
  if (!user) return <LoginPage />;
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<IndexPage />} />
        <Route path="home" element={<HomePage />} />
        <Route
          path="users"
          element={
            <RequirePermission permission="user.view">
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route
          path="roles"
          element={
            <RequirePermission permission="role.view">
              <RolesPage />
            </RequirePermission>
          }
        />
        <Route
          path="audit"
          element={
            <RequirePermission permission="audit.view">
              <AuditPage />
            </RequirePermission>
          }
        />
        <Route
          path="catalog"
          element={
            <RequirePermission permission="catalog.view">
              <CatalogPage />
            </RequirePermission>
          }
        />
        <Route
          path="imports"
          element={
            <RequirePermission permission="import.view">
              <ImportPage />
            </RequirePermission>
          }
        />
        <Route
          path="position"
          element={
            <RequirePermission permission="position.view">
              <PositionPage />
            </RequirePermission>
          }
        />
        <Route
          path="position/detail"
          element={
            <RequirePermission permission="position.view">
              <PositionDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="blocks"
          element={
            <RequirePermission permission="block.view">
              <BlocksPage />
            </RequirePermission>
          }
        />
        <Route
          path="delivery-plans"
          element={
            <RequirePermission permission="delivery-plan.view">
              <DeliveryPlanPage />
            </RequirePermission>
          }
        />
        <Route
          path="purchase-requests"
          element={
            <RequirePermission permission="purchase-request.view">
              <PurchaseRequestsPage />
            </RequirePermission>
          }
        />
        <Route
          path="transfers"
          element={
            <RequirePermission permission="transfer.view">
              <TransferListPage />
            </RequirePermission>
          }
        />
        <Route
          path="transfers/:transferNumber"
          element={
            <RequirePermission permission="transfer.view">
              <TransferDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="reports"
          element={
            <RequirePermission permission="report.view">
              <Suspense fallback={<ReportsLoading />}>
                <ReportsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </BrowserRouter>
  );
}
