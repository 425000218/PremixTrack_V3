// Lớp 3: cài ImportFileReader — đọc xlsx → parser thuần → SHA-256 của file gốc, cho 6 loại file của F03b.
// Chép từ PremixTrack-FE XlsxOnHandFileReader, XlsxMovementFileReader, XlsxPoPendingFileReader, XlsxPoReceiptFileReader,
// XlsxTransferFileReader, XlsxForecastFileReader (6 lớp giống nhau gộp thành một); file hỏng → issues, không ném lỗi.
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { RowIssue } from '../domain/rowIssue.js';
import type {
  ForecastFile,
  ImportFileReader,
  MovementFile,
  OnHandFile,
  PoPendingFile,
  PoReceiptFile,
  TransferFile,
} from '../ports.js';
import { readWorkbook } from './excel/read-workbook.js';
import { parseForecast } from './parsers/forecast.parser.js';
import { parseMovement } from './parsers/movement.parser.js';
import { parseOnHand } from './parsers/on-hand.parser.js';
import { parsePoPending } from './parsers/po-pending.parser.js';
import { parsePoReceipt } from './parsers/po-receipt.parser.js';
import { parseTransfer } from './parsers/transfer.parser.js';
import type { WorkbookRows } from './parsers/sheet-rows.js';

const UNREADABLE: RowIssue = { sheet: '(file)', message: 'Không đọc được file Excel' };

const sha256 = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

/** Đọc workbook rồi phân tích; lỗi đọc (file không phải Excel, hỏng) → `fallback`. */
function parseWith<T>(content: Uint8Array, parse: (workbook: WorkbookRows) => T, fallback: T): T & { checksum: string } {
  const checksum = sha256(content);
  try {
    return { ...parse(readWorkbook(content)), checksum };
  } catch {
    return { ...fallback, checksum };
  }
}

@Injectable()
export class XlsxImportFileReader implements ImportFileReader {
  readOnHand(content: Uint8Array): OnHandFile {
    return parseWith(content, parseOnHand, { rows: [], transitRows: [], issues: [UNREADABLE], totalRows: 0, skippedRows: 0 });
  }

  readMovement(content: Uint8Array): MovementFile {
    return parseWith(content, parseMovement, { rows: [], issues: [UNREADABLE], totalRows: 0 });
  }

  readPoPending(content: Uint8Array): PoPendingFile {
    return parseWith(content, parsePoPending, { rows: [], issues: [UNREADABLE], totalRows: 0 });
  }

  readPoReceipt(content: Uint8Array): PoReceiptFile {
    return parseWith(content, parsePoReceipt, { rows: [], issues: [UNREADABLE], totalRows: 0 });
  }

  readTransfer(content: Uint8Array): TransferFile {
    return parseWith(content, parseTransfer, { rows: [], issues: [UNREADABLE], totalRows: 0 });
  }

  readForecast(content: Uint8Array): ForecastFile {
    return parseWith(content, parseForecast, { sheet: '(file)', rows: [], issues: [UNREADABLE], totalRows: 0, materialRows: 0 });
  }
}
