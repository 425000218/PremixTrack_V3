// Quy ước tên stored procedure usp_<Module>_<HànhĐộng> (C4, chốt 15/10/2026).
import { describe, expect, it } from 'vitest';
import { qualifyProcedure } from '../../src/database/procedure.service.js';

describe('qualifyProcedure', () => {
  it('thêm schema dbo.', () => {
    expect(qualifyProcedure('usp_Block_Create')).toBe('dbo.usp_Block_Create');
    expect(qualifyProcedure('usp_PurchaseRequest_GetForExport')).toBe('dbo.usp_PurchaseRequest_GetForExport');
  });

  it.each(['sp_Block_Create', 'usp_Block', 'dbo.usp_Block_Create', 'usp_Block_Create; DROP TABLE x', 'usp_Block_Create--'])(
    'từ chối %s',
    (name) => {
      expect(() => qualifyProcedure(name)).toThrow(/usp_/);
    },
  );
});
