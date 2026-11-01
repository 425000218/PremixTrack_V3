// Chữ của trang chủ (client/src/home/). Tên vai trò, tên nhà máy do server trả nên không nằm ở đây (AC-ALL-04.4).
export const vi = {
  account: 'Tài khoản của tôi',
  username: 'Tên đăng nhập',
  email: 'Email',
  role: 'Vai trò',
  factoryScope: 'Phạm vi nhà máy',
  allFactories: 'Mọi nhà máy',
  assignedFactories: (ids: string) => `Nhà máy được gán: ${ids}`,
  noneAssigned: 'chưa có',
  permissionCount: 'Số quyền',
  timeZone: 'Múi giờ',
};

export const en: typeof vi = {
  account: 'My account',
  username: 'Username',
  email: 'Email',
  role: 'Role',
  factoryScope: 'Factory scope',
  allFactories: 'All factories',
  assignedFactories: (ids: string) => `Assigned factories: ${ids}`,
  noneAssigned: 'none',
  permissionCount: 'Permissions',
  timeZone: 'Time zone',
};
