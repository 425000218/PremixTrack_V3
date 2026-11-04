// Đặt chủ đề sáng/tối SỚM, trước khi CSS và React nạp, để F5 không nháy chủ đề sai (AC-ALL-05.3).
// Là file riêng (không script nội tuyến) vì helmet() cấm script nội tuyến. Khóa phải bằng THEME_STORAGE_KEY trong src/theme/themeStorage.ts (test so khóa).
(function () {
  var choice = 'system';
  try {
    var saved = window.localStorage.getItem('premixtrack_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') choice = saved;
  } catch (e) {
    choice = 'system';
  }
  var dark = choice === 'dark';
  if (choice === 'system') {
    try {
      dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) {
      dark = false;
    }
  }
  var root = document.documentElement;
  if (dark) root.classList.add('dark');
  root.style.colorScheme = dark ? 'dark' : 'light';
})();

// Tiêu đề tab theo ngôn ngữ đã chọn, đặt SỚM để F5 ở tiếng Anh không nháy tiêu đề tiếng Việt của index.html (I18nProvider đặt lại khi React nạp).
// Chỉ ĐỌC khóa premixtrack_language (khóa của i18n/storage.ts); chuỗi EN phải bằng common.pageTitle của từ điển (test so).
(function () {
  try {
    if (window.localStorage.getItem('premixtrack_language') === 'en') document.title = 'PremixTrack — Premix inventory tracking';
  } catch (e) {
    /* kho bị chặn: giữ tiêu đề tiếng Việt mặc định */
  }
})();
