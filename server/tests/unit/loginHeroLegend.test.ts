// AC-ALL-01.7, AC-ALL-01.8: màn Đăng nhập chia đôi từ 1024px. AC-RPT-00.12, AC-RPT-00.13: chú giải biểu đồ Báo cáo làm mờ chuỗi khác.
// Quét mã nguồn dạng văn bản (CI server không cài thư viện client); hành vi thật đo trên trình duyệt, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

const login = src('auth/LoginPage.tsx');
const messages = src('i18n/messages/auth.ts');
const brand = src('theme/brand.css');
const legend = src('reports/charts/ChartLegend.tsx');
const charts = src('reports/charts/ReportCharts.tsx');
const frame = src('reports/charts/ChartFrame.tsx');

describe('AC-ALL-01.7: nửa trái màn Đăng nhập từ 1024px', () => {
  it('AC-ALL-01.7: nửa trái chỉ hiện từ lg, chiếm 7/12, nền bg-login-hero, nửa phải 5/12', () => {
    expect(login).toMatch(/<aside[^>]*className="hidden [^"]*lg:col-span-7 lg:flex[^"]*bg-login-hero"/);
    expect(login).toMatch(/<main[^>]*lg:col-span-5/);
    expect(login).toContain('lg:grid-cols-12');
  });

  it('AC-ALL-01.7: logo bản nền tối từ cấu hình thương hiệu, không phụ thuộc chủ đề', () => {
    expect(login).toContain('BRAND.logo.vertical.dark.src');
  });

  it('AC-ALL-01.7: nền chuyển xanh LHU → đỏ đô chỉ pha từ biến thương hiệu trong brand.css, chữ sáng', () => {
    const hero = brand.match(/--login-hero:\s*linear-gradient\([^;]*;/)?.[0] ?? '';
    expect(hero).toContain('var(--brand-blue)');
    expect(hero).toContain('var(--brand-red)');
    expect(hero).toContain('var(--ink)');
    expect(hero).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(brand).toMatch(/@utility bg-login-hero \{[^}]*color: var\(--ink-dark\)/);
  });

  it('AC-ALL-01.7: ba ô mô tả đúng chữ, VI và EN cùng số ô, qua từ điển', () => {
    expect(messages).toContain("{ value: '6', label: 'nhà máy' }");
    expect(messages).toContain("{ value: '28 ngày', label: 'Dự phóng tồn' }");
    expect(messages).toContain("{ value: '5 mức', label: 'cảnh báo theo DOI' }");
    expect(messages).toContain("{ value: '6', label: 'factories' }");
    expect(messages.match(/stats: \[/g)).toHaveLength(2);
    expect(login).toContain('t.auth.login.hero.stats.map');
    expect(login).not.toMatch(/nhà máy|Dự phóng|cảnh báo/);
  });

  it('AC-ALL-01.7: nửa phải giữ form AC-ALL-01.5, .6 (biểu tượng, nút mắt, cụm chủ đề và ngôn ngữ)', () => {
    expect(login).toContain('<UtilityCluster />');
    expect(login).toContain('leadingIcon={<User');
    expect(login).toContain('leadingIcon={<Lock');
    expect(login).toContain('aria-pressed={showPassword}');
  });
});

describe('AC-ALL-01.8: dưới 1024px và không gọi API', () => {
  it('AC-ALL-01.8: nửa trái ẩn mặc định (hidden), logo của form chỉ hiện dưới lg', () => {
    expect(login).toMatch(/<aside[^>]*className="hidden /);
    expect(login).toMatch(/<span className="lg:hidden">\s*<BrandLogo variant="vertical" \/>/);
  });

  it('AC-ALL-01.8: không gọi API cho nửa trái; logic đăng nhập giữ nguyên', () => {
    expect(login).not.toMatch(/fetch\(|useEffect|useQuery|apiGet/);
    expect(login).toContain('await login(username.trim(), password);');
    expect(login).toContain('err instanceof ApiError ? err.message : t.auth.login.failed');
  });
});

describe('AC-RPT-00.12: chú giải làm mờ chuỗi khác', () => {
  it('AC-RPT-00.12: một ChartLegend dùng chung cho cột chồng và đường', () => {
    expect(charts.match(/<ChartLegend /g)).toHaveLength(2);
    expect(charts).toContain('kind="bar"');
    expect(charts).toContain('kind="line"');
    expect(charts.match(/useSeriesHighlight\(\)/g)).toHaveLength(2);
  });

  it('AC-RPT-00.12: độ mờ 0,15 áp qua fillOpacity (cột) và strokeOpacity (đường, chấm)', () => {
    expect(legend).toContain('DIM_OPACITY = 0.15');
    expect(charts).toContain('fillOpacity={hl.opacityOf(seriesDataKey(i))}');
    expect(charts).toContain('strokeOpacity={hl.opacityOf(seriesDataKey(i))}');
  });

  it('AC-RPT-00.12: rê chuột và focus bật, rời chuột và mất focus tắt', () => {
    expect(legend).toContain('onMouseEnter={() => onActivate(key)}');
    expect(legend).toContain('onMouseLeave={() => onActivate(null)}');
    expect(legend).toContain('onFocus={() => onActivate(key)}');
    expect(legend).toContain('onBlur={() => onActivate(null)}');
  });
});

describe('AC-RPT-00.13: truy cập của chú giải', () => {
  it('AC-RPT-00.13: mục là nút Tab tới được, có vòng focus, ghi tên chuỗi, đường dự báo nét đứt', () => {
    expect(legend).toContain('<button');
    expect(legend).toContain('type="button"');
    expect(legend).toContain('focus-visible:outline-2');
    expect(legend).toContain('String(e.value)');
    expect(legend).toContain('border-dashed');
  });

  it('AC-RPT-00.13: hiệu ứng chuyển độ mờ chỉ dưới motion-safe', () => {
    expect(frame).toContain('motion-safe:[&_path]:transition-[fill-opacity,stroke-opacity]');
    expect(frame).not.toMatch(/(?<!motion-safe:)\[&_path\]:transition/);
  });
});
