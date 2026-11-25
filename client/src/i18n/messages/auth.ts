// Chữ của đăng nhập, đổi mật khẩu, phiên (client/src/auth/).
export const vi = {
  login: {
    title: 'Đăng nhập',
    username: 'Tên đăng nhập',
    password: 'Mật khẩu',
    submit: 'Đăng nhập',
    busy: 'Đang đăng nhập…',
    required: 'Nhập tên đăng nhập và mật khẩu',
    failed: 'Không đăng nhập được',
    showPassword: 'Hiện mật khẩu',
    hidePassword: 'Ẩn mật khẩu',
    // Nửa trái màn Đăng nhập từ 1024 px (AC-ALL-01.7): chữ cố định, không gọi API trước khi đăng nhập.
    hero: {
      title: 'Tồn kho premix, nhìn một lần là rõ',
      intro: 'Theo dõi tồn kho, dự phóng và đặt hàng nguyên liệu premix cho các nhà máy trong một màn hình.',
      stats: [
        { value: '6', label: 'nhà máy' },
        { value: '28 ngày', label: 'Dự phóng tồn' },
        { value: '5 mức', label: 'cảnh báo theo DOI' },
      ],
    },
  },
  sessionExpired: 'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại',
  sessionChecking: 'Đang kiểm tra phiên đăng nhập…',
  changePassword: {
    title: 'Đổi mật khẩu',
    current: 'Mật khẩu hiện tại',
    next: (min: number) => `Mật khẩu mới (tối thiểu ${min} ký tự)`,
    confirm: 'Nhập lại mật khẩu mới',
    busy: 'Đang lưu…',
    requiredCurrent: 'Nhập mật khẩu hiện tại',
    tooShort: (min: number) => `Mật khẩu mới tối thiểu ${min} ký tự`,
    mismatch: 'Nhập lại mật khẩu mới không khớp',
    failed: 'Không đổi được mật khẩu',
  },
};

export const en: typeof vi = {
  login: {
    title: 'Sign in',
    username: 'Username',
    password: 'Password',
    submit: 'Sign in',
    busy: 'Signing in…',
    required: 'Enter your username and password',
    failed: 'Could not sign in',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    hero: {
      title: 'Premix stock, clear at a glance',
      intro: 'Track stock, projections and premix material orders for every factory on one screen.',
      stats: [
        { value: '6', label: 'factories' },
        { value: '28 days', label: 'Stock projection' },
        { value: '5 levels', label: 'DOI-based alerts' },
      ],
    },
  },
  sessionExpired: 'Your session has expired, please sign in again',
  sessionChecking: 'Checking your session…',
  changePassword: {
    title: 'Change password',
    current: 'Current password',
    next: (min: number) => `New password (at least ${min} characters)`,
    confirm: 'Confirm new password',
    busy: 'Saving…',
    requiredCurrent: 'Enter your current password',
    tooShort: (min: number) => `New password must be at least ${min} characters`,
    mismatch: 'The new passwords do not match',
    failed: 'Could not change the password',
  },
};
