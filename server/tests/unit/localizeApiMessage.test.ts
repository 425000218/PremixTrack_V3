// Chữ lỗi do client sinh được dịch lại theo ngôn ngữ hiện hành khi hiển thị (AC-ALL-04.2); thông báo do server trả giữ nguyên (AC-ALL-04.4).
import { afterEach, describe, expect, it } from 'vitest';
import { localizeApiMessage } from '../../../client/src/api/client';
import { setCurrentLanguage } from '../../../client/src/i18n/current';

describe('localizeApiMessage', () => {
  afterEach(() => setCurrentLanguage('vi'));

  it('AC-ALL-04.2: lỗi HTTP do client sinh đổi theo ngôn ngữ hiện hành', () => {
    setCurrentLanguage('en');
    expect(localizeApiMessage('Không gọi được API (HTTP 502)')).toBe('Cannot call the API (HTTP 502)');
    setCurrentLanguage('vi');
    expect(localizeApiMessage('Cannot call the API (HTTP 502)')).toBe('Không gọi được API (HTTP 502)');
  });

  it('AC-ALL-04.2: lỗi mất kết nối do client sinh đổi theo ngôn ngữ hiện hành', () => {
    setCurrentLanguage('en');
    expect(localizeApiMessage('Không gọi được server')).toBe('Cannot reach the server');
    setCurrentLanguage('vi');
    expect(localizeApiMessage('Cannot reach the server')).toBe('Không gọi được server');
  });

  it('AC-ALL-04.4: thông báo do server trả giữ nguyên ở cả hai ngôn ngữ', () => {
    for (const lang of ['vi', 'en'] as const) {
      setCurrentLanguage(lang);
      expect(localizeApiMessage('Không xóa được: tài khoản đã có nhật ký')).toBe('Không xóa được: tài khoản đã có nhật ký');
      expect(localizeApiMessage('Server said (HTTP 409)')).toBe('Server said (HTTP 409)');
    }
    expect(localizeApiMessage(null)).toBe('');
  });
});
