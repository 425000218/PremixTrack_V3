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
