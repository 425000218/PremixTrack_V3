// AC-T35.10: suggestDeliveries khớp đáp án tính tay của các cặp thật (DB dev, dữ liệu ảo, ngày chốt 10/10/2026) —
// docs/tasks/TASK-035-dap-an.md phần B. Fixture sinh từ phép tính tay độc lập, không sửa tay.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { suggestDeliveries, type SuggestDeliveriesInput } from '../../src/modules/position/domain/suggestDeliveries.js';

interface ExpectedCase {
  pair: string;
  input: SuggestDeliveriesInput;
  expected: {
    deliveries: { date: string; kg: number; milestoneDate: string; late: boolean; k: number; lines: { poNumber: string; supplierCode: string; kg: number }[] }[];
    shortage: { fromDate: string; kg: number } | null;
  };
}

describe('suggestDeliveries — đáp án tính tay cặp thật (AC-T35.10)', () => {
  const fixture = JSON.parse(readFileSync(path.resolve(__dirname, '../fixtures/suggest-deliveries-expected.json'), 'utf8')) as { cases: ExpectedCase[] };
  const cases = fixture.cases;

  it('fixture có đủ 4 cặp chủ dự án chọn', () => {
    expect(cases.map((c) => c.pair)).toEqual(['HG·3302060', 'BD1·3302060', 'DN·2300401', 'BD·3300150']);
  });

  for (const c of cases) {
    it(`${c.pair}: ngày giao, lượng, mốc, trễ, k, dòng PO, thiếu nguồn`, () => {
      const r = suggestDeliveries(c.input);
      expect(
        r.deliveries.map((x) => ({
          date: x.date,
          kg: x.kg,
          milestoneDate: x.milestoneDate,
          late: x.late,
          k: x.k,
          lines: x.lines.map((l) => ({ poNumber: l.poNumber, supplierCode: l.supplierCode, kg: l.kg })),
        })),
      ).toEqual(c.expected.deliveries);
      expect(r.shortage).toEqual(c.expected.shortage);
    });
  }
});
