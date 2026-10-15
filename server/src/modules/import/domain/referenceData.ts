// Mã tra cứu lấy từ danh mục đã nạp (Master Data), dùng để kiểm dòng của file giao dịch (BR-02, BR-21).

export interface ReferenceData {
  /** Mã kho (WarehouseCode, viết hoa) → FactoryID. */
  factoryIdByWarehouse: Map<string, number>;
  /** Mã nhà máy (FactoryCode, viết hoa) → FactoryID; file Forecast dùng mã này (Q-020). */
  factoryIdByCode: Map<string, number>;
  /** Mã NL (viết hoa) → MaterialID. */
  materialIdByCode: Map<string, number>;
  /** Cặp có trong Plant Items: khóa `${factoryId}|${materialId}`. */
  plantItemPairs: Set<string>;
}

export const pairKey = (factoryId: number, materialId: number) => `${factoryId}|${materialId}`;
