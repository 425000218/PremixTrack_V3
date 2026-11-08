// AC-T4.05 của FE, chuyển sang bản 3 (rules mục Kiến trúc, G4): code domain (modules/*/domain/ và common/errors.ts)
// chỉ import domain khác hoặc common/errors.ts; không import NestJS, TypeORM, mssql, xlsx, react, không đọc process.env, giờ hệ thống.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const srcRoot = path.resolve(__dirname, '../../src');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : full.endsWith('.ts') ? [full] : [];
  });
}

function domainFiles(): string[] {
  const modulesDir = path.join(srcRoot, 'modules');
  const moduleDomains = readdirSync(modulesDir)
    .map((m) => path.join(modulesDir, m, 'domain'))
    .filter((d) => {
      try {
        return statSync(d).isDirectory();
      } catch {
        return false;
      }
    });
  return [path.join(srcRoot, 'common', 'errors.ts'), ...moduleDomains.flatMap(filesUnder)];
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map(
    (m) => m[1] ?? m[2],
  );
}

function isDomainPath(resolved: string): boolean {
  const rel = path.relative(srcRoot, resolved).split(path.sep);
  return rel.join('/') === 'common/errors.js' || (rel[0] === 'modules' && rel[2] === 'domain');
}

describe('hướng phụ thuộc của Domain', () => {
  const files = domainFiles();

  it('có file Domain để kiểm', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [path.relative(srcRoot, f), f]))('%s chỉ import code Domain', (_rel, file) => {
    for (const spec of importsOf(file)) {
      expect(spec.startsWith('.'), `"${spec}" là thư viện ngoài`).toBe(true);
      const resolved = path.resolve(path.dirname(file), spec);
      expect(isDomainPath(resolved), `"${spec}" nằm ngoài Domain`).toBe(true);
    }
    expect(readFileSync(file, 'utf8')).not.toMatch(/process\.env|new Date\(\s*\)|Date\.now\(/);
  });
});

// Ngoại lệ có chủ đích (TASK-du-bao-chot, plan mục 8.2): module `import` được import MỘT hàm thuần của vị thế để cột "Đang dùng"
// dùng cùng hàm chọn dự báo với bảng Vị thế (G3, một nơi tính). Mọi import khác từ `modules/position/` trong `modules/import/` là vi phạm.
describe('import chéo module: import → position', () => {
  const importDir = path.join(srcRoot, 'modules', 'import');
  const ALLOWED = ['modules/position/domain/forecastSelection.ts', 'modules/position/domain/demandOverride.ts'];

  it('module import chỉ lấy từ position đúng hai hàm thuần trong domain/ đã cho phép', () => {
    const found = new Set<string>();
    for (const file of filesUnder(importDir)) {
      for (const spec of importsOf(file)) {
        if (!spec.startsWith('.')) continue;
        const resolved = path.relative(srcRoot, path.resolve(path.dirname(file), spec)).split(path.sep).join('/').replace(/\.js$/, '.ts');
        if (resolved.startsWith('modules/position/')) found.add(resolved);
      }
    }
    expect([...found].filter((f) => !ALLOWED.includes(f))).toEqual([]);
    expect(found.has('modules/position/domain/forecastSelection.ts')).toBe(true);
  });
});
