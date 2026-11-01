// Chữ của khung trang sau đăng nhập và trang chặn quyền (client/src/layout/).
export const vi = {
  mainMenu: 'Menu chính',
  menu: {
    dashboard: 'Bảng điều khiển',
    position: 'Vị thế',
    blocks: 'Tồn bị khóa',
    deliveryPlans: 'Kế hoạch giao',
    purchaseRequests: 'Đề nghị mua',
    catalog: 'Danh mục',
    imports: 'Nạp dữ liệu',
    transfers: 'Điều chuyển',
    users: 'Tài khoản',
    roles: 'Phân quyền',
    audit: 'Nhật ký',
    home: 'Tài khoản của tôi',
  },
  changePassword: 'Đổi mật khẩu',
  logout: 'Đăng xuất',
  backHome: 'Về trang chủ',
  forbidden: {
    title: 'Không có quyền',
    text: 'Tài khoản của bạn không có quyền mở màn hình này. Liên hệ quản trị nếu cần.',
  },
  notFound: {
    title: 'Không tìm thấy trang',
    text: 'Đường dẫn không tồn tại.',
  },
};

export const en: typeof vi = {
  mainMenu: 'Main menu',
  menu: {
    dashboard: 'Dashboard',
    position: 'Position',
    blocks: 'Blocked stock',
    deliveryPlans: 'Delivery plans',
    purchaseRequests: 'Purchase requests',
    catalog: 'Catalog',
    imports: 'Data import',
    transfers: 'Transfers',
    users: 'Accounts',
    roles: 'Permissions',
    audit: 'Audit log',
    home: 'My account',
  },
  changePassword: 'Change password',
  logout: 'Sign out',
  backHome: 'Back to home',
  forbidden: {
    title: 'No permission',
    text: 'Your account does not have permission to open this screen. Contact an administrator if needed.',
  },
  notFound: {
    title: 'Page not found',
    text: 'This path does not exist.',
  },
};
