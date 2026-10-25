// Dựng table-valued parameter cho SP nạp dữ liệu. Cột của sql.Table phải đúng thứ tự, đúng kiểu với CREATE TYPE trong
// database/procedures/_types/. Dùng chung cho Master (sql-master-data-import.repository.ts) và F03b.
import sql from 'mssql';

export type TvpCell = string | number | null;

/** Dựng TVP: tên kiểu (dbo.<Type>), cột (tên, kiểu), các dòng. */
export function tvp(typeName: string, columns: [string, sql.ISqlType][], rows: TvpCell[][]): sql.Table {
  const table = new sql.Table(typeName);
  for (const [name, type] of columns) table.columns.add(name, type as never, { nullable: true });
  for (const row of rows) table.rows.add(...row);
  return table;
}

/**
 * Cột kg: DECIMAL(18,0) như các cột ...QtyKg của bảng. PHẢI là hàm tạo kiểu MỚI cho từng cột: `table.columns.add` ghi tên cột
 * vào chính đối tượng kiểu được truyền vào, nên dùng chung một đối tượng cho nhiều cột làm mọi cột mang tên của cột cuối.
 */
export const kg = () => sql.Decimal(18, 0);

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. Driver mssql trả Date ở UTC nửa đêm, hoặc chuỗi tùy cấu hình. */
export function dateOnly(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

/** Thời điểm SQL (DATETIME2) → ISO 8601 UTC. */
export function instant(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}
