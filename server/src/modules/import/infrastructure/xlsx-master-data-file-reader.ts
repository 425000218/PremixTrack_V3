// Lớp 3: cài MasterDataFileReader — đọc xlsx → parser thuần → SHA-256 của file gốc.
// Chép từ PremixTrack-FE XlsxMasterDataFileReader.ts; thêm @Injectable để NestJS gắn vào DI.
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { MasterDataFile, MasterDataFileReader } from '../ports.js';
import { readWorkbook } from './excel/read-workbook.js';
import { parseMasterData } from './parsers/master-data.parser.js';

@Injectable()
export class XlsxMasterDataFileReader implements MasterDataFileReader {
  read(content: Uint8Array): MasterDataFile {
    const checksum = createHash('sha256').update(content).digest('hex');
    let workbook;
    try {
      workbook = readWorkbook(content);
    } catch {
      return {
        data: { plants: [], items: [], plantItems: [], vendors: [] },
        issues: [{ sheet: '(file)', message: 'Không đọc được file Excel' }],
        totalRows: 0,
        checksum,
      };
    }
    const parsed = parseMasterData(workbook);
    return { ...parsed, checksum };
  }
}
