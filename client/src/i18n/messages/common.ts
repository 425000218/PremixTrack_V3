// Chữ dùng chung nhiều màn hình (bảng, nút, trạng thái). Chỉ T1 thêm vào file này; nhóm sau thiếu chữ thì đặt khóa trong file module của mình.
export const vi = {
  appName: 'PremixTrack',
  pageTitle: 'PremixTrack — Theo dõi tồn kho premix',
  tagline: 'Theo dõi tồn kho, đặt hàng nguyên liệu premix',
  cancel: 'Hủy',
  close: 'Đóng',
  save: 'Lưu',
  loading: 'Đang tải…',
  noRows: 'Không có dòng nào',
  none: '—',
  language: {
    group: 'Ngôn ngữ',
    vi: 'Tiếng Việt',
    en: 'Tiếng Anh',
  },
  table: {
    search: 'Tìm kiếm',
    pageSize: 'Số dòng mỗi trang',
    all: 'Tất cả',
    rows: (n: string) => `${n} dòng`,
    prev: 'Trước',
    next: 'Sau',
    page: (page: string, total: string) => `Trang ${page} / ${total}`,
  },
  api: {
    network: 'Không gọi được server',
    ok: 'Thành công',
    http: (status: number) => `Không gọi được API (HTTP ${status})`,
  },
};

export const en: typeof vi = {
  appName: 'PremixTrack',
  pageTitle: 'PremixTrack — Premix inventory tracking',
  tagline: 'Premix inventory tracking and material ordering',
  cancel: 'Cancel',
  close: 'Close',
  save: 'Save',
  loading: 'Loading…',
  noRows: 'No rows',
  none: '—',
  language: {
    group: 'Language',
    vi: 'Vietnamese',
    en: 'English',
  },
  table: {
    search: 'Search',
    pageSize: 'Rows per page',
    all: 'All',
    rows: (n: string) => `${n} ${n === '1' ? 'row' : 'rows'}`,
    prev: 'Previous',
    next: 'Next',
    page: (page: string, total: string) => `Page ${page} / ${total}`,
  },
  api: {
    network: 'Cannot reach the server',
    ok: 'Success',
    http: (status: number) => `Cannot call the API (HTTP ${status})`,
  },
};
