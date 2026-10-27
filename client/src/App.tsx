// Khung giao diện: chưa đăng nhập → trang đăng nhập (ở mọi đường dẫn); đã đăng nhập → khung có menu theo quyền và các màn hình.
// Token chỉ trong bộ nhớ (F5 phải đăng nhập lại); sau khi đăng nhập, router hiện đúng đường dẫn đang mở.
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { can } from './auth/authApi';
import { LoginPage } from './auth/LoginPage';
import { CatalogPage } from './catalog/CatalogPage';
import { DashboardPage } from './dashboard/DashboardPage';
import { DeliveryPlanPage } from './delivery-plans/DeliveryPlanPage';
import { HomePage } from './home/HomePage';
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

/** Trang chủ: Bảng điều khiển cho người có dashboard.view; không có thì trang thông tin tài khoản. */
function IndexPage() {
  const { user } = useAuth();
  return can(user, 'dashboard.view') ? <DashboardPage /> : <HomePage />;
}

function Shell() {
  const { user } = useAuth();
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
