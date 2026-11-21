// AC-ALL-01.5, AC-ALL-01.6: biểu tượng ở màn Đăng nhập và nút mắt hiện/ẩn mật khẩu.
// Quét mã nguồn dạng văn bản, KHÔNG import module client có `react` (CI server không cài thư viện của client).
// Hành vi thật (đổi type, focus, Enter gửi form, 375px/1536px, Sáng/Tối, VI/EN) đo trên trình duyệt, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

const login = src('auth/LoginPage.tsx');
const field = src('ui/Field.tsx');
const messages = src('i18n/messages/auth.ts');

describe('AC-ALL-01.5: biểu tượng trong ô và trên nút Đăng nhập', () => {
  it('AC-ALL-01.5: lấy User, Lock, LogIn, Eye, EyeOff từ lucide-react', () => {
    expect(login).toMatch(/import \{ Eye, EyeOff, Lock, LogIn, User \} from 'lucide-react';/);
  });

  it('AC-ALL-01.5: ô tên đăng nhập có icon User, ô mật khẩu có icon Lock, qua leadingIcon của Field dùng chung', () => {
    expect(login).toMatch(/label=\{t\.auth\.login\.username\} leadingIcon=\{<User /);
    expect(login).toMatch(/label=\{t\.auth\.login\.password\}[\s\S]*?leadingIcon=\{<Lock /);
  });

  it('AC-ALL-01.5: nút Đăng nhập có icon LogIn trước chữ, aria-hidden; lúc đang gửi chỉ còn vòng quay', () => {
    expect(login).toMatch(/\{!busy && <LogIn aria-hidden="true"[^>]*\/>\}\s*\{busy \? t\.auth\.login\.busy : t\.auth\.login\.submit\}/);
  });

  it('AC-ALL-01.5: Field đặt icon đầu ô aria-hidden, không nhận chuột, màu token fg-muted; nới lề trong ô nhập', () => {
    expect(field).toMatch(/leadingIcon\?: ReactNode/);
    expect(field).toMatch(/trailing\?: ReactNode/);
    expect(field).toMatch(/<span aria-hidden="true" className="pointer-events-none absolute [^"]*text-fg-muted/);
    expect(field).toContain("'[&>input]:pl-9'");
    expect(field).toContain("'[&>input]:pr-11'");
  });

  it('AC-ALL-01.5: không mã màu cứng, không lớp màu thô Tailwind ở màn Đăng nhập và Field', () => {
    for (const code of [login, field]) {
      expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code).not.toMatch(/\b(?:text|bg|border)-(?:slate|gray|blue|red|white|black)\b/);
    }
  });

  it('AC-ALL-01.5 (G6): không có phần Đăng ký', () => {
    expect(login).not.toMatch(/register|UserPlus/i);
  });
});

describe('AC-ALL-01.6: nút mắt hiện/ẩn mật khẩu', () => {
  const eye = login.slice(login.indexOf('trailing={'), login.indexOf('</button>'));

  it('AC-ALL-01.6: là button type="button" (không gửi form), aria-label đổi theo trạng thái, có aria-pressed', () => {
    expect(eye).toContain('<button');
    expect(eye).toContain('type="button"');
    expect(eye).toContain('aria-label={showPassword ? t.auth.login.hidePassword : t.auth.login.showPassword}');
    expect(eye).toContain('aria-pressed={showPassword}');
  });

  it('AC-ALL-01.6: vòng focus chung, vùng bấm rộng 40px và cao ≥ 40px ở màn < 768px', () => {
    expect(eye).toMatch(/\$\{FOCUS_RING\}/);
    expect(eye).toMatch(/\bw-10\b/);
    expect(eye).toMatch(/max-md:min-h-10/);
  });

  it('AC-ALL-01.6: ô mật khẩu đổi type password/text; bấm chuột không lấy focus khỏi ô; icon đổi Eye/EyeOff', () => {
    expect(login).toContain("type={showPassword ? 'text' : 'password'}");
    expect(eye).toContain('onMouseDown={(e) => e.preventDefault()}');
    expect(eye).toContain('onClick={() => setShowPassword((v) => !v)}');
    expect(eye).toMatch(/showPassword \? <EyeOff aria-hidden="true"[^>]*\/> : <Eye aria-hidden="true"/);
  });

  it('AC-ALL-01.6: chữ nút có ở cả VI và EN trong từ điển', () => {
    expect(messages).toContain("showPassword: 'Hiện mật khẩu'");
    expect(messages).toContain("hidePassword: 'Ẩn mật khẩu'");
    expect(messages).toContain("showPassword: 'Show password'");
    expect(messages).toContain("hidePassword: 'Hide password'");
  });
});
