// Chốt chặn tĩnh cho favicon (nhận diện ĐH Lạc Hồng, Q-060): file có thật trong client/public và index.html trỏ tới chúng.
// Vite chép client/public vào dist, serve-web.ts phục vụ file thật nên chỉ cần kiểm nguồn ở đây.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const clientDir = path.resolve(__dirname, '../../../client');
const publicDir = path.join(clientDir, 'public');
const indexHtml = readFileSync(path.join(clientDir, 'index.html'), 'utf8');

describe('favicon', () => {
  it('favicon.ico là ICO hợp lệ chứa các kích thước 16, 32, 48', () => {
    const ico = readFileSync(path.join(publicDir, 'favicon.ico'));
    expect(ico.readUInt16LE(0)).toBe(0); // reserved
    expect(ico.readUInt16LE(2)).toBe(1); // type = icon
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16]).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it('favicon-32.png và apple-touch-icon.png là PNG đúng kích thước', () => {
    const dims = (name: string) => {
      const png = readFileSync(path.join(publicDir, name));
      expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
      return [png.readUInt32BE(16), png.readUInt32BE(20)];
    };
    expect(dims('favicon-32.png')).toEqual([32, 32]);
    expect(dims('apple-touch-icon.png')).toEqual([180, 180]);
  });

  it('index.html khai báo link icon cùng origin, không script nội tuyến', () => {
    expect(indexHtml).toContain('rel="icon" href="/favicon.ico"');
    expect(indexHtml).toContain('href="/favicon-32.png"');
    expect(indexHtml).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(indexHtml).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });
});
