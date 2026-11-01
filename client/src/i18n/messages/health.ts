// Chữ của thẻ trạng thái hệ thống (client/src/health/). Thông báo và lý do do server trả giữ nguyên (AC-ALL-04.4).
export const vi = {
  title: 'Trạng thái hệ thống',
  recheck: 'Kiểm tra lại',
  checking: 'Đang kiểm tra…',
  app: 'Ứng dụng',
  today: 'Hôm nay',
  database: (name: string) => `CSDL ${name}`,
  reason: 'Lý do',
  compatibility: 'Mức tương thích',
  needLevel: '(cần 150)',
};

export const en: typeof vi = {
  title: 'System status',
  recheck: 'Check again',
  checking: 'Checking…',
  app: 'Application',
  today: 'Today',
  database: (name: string) => `Database ${name}`,
  reason: 'Reason',
  compatibility: 'Compatibility level',
  needLevel: '(150 required)',
};
