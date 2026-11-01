// Đọc file schema SQL (dạng CREATE TABLE … của PremixTrack) để đếm bảng, cột, CHECK, FK, UNIQUE (G2).
// Chỉ hiểu đúng phong cách của file schema dự án (mỗi cột một dòng, ràng buộc khai bằng CONSTRAINT <tên>);
// đủ để so với baseline, không phải bộ phân tích T-SQL tổng quát.

export interface SchemaSummary {
  tables: Record<string, string[]>;
  check: string[];
  foreignKey: string[];
  /** Ràng buộc UNIQUE và chỉ mục duy nhất (CREATE UNIQUE INDEX). */
  unique: string[];
}

/** Bỏ chú thích `-- …` (không nằm trong chuỗi N'…'). */
function stripLineComments(sql: string): string {
  return sql
    .split(/\r?\n/)
    .map((line) => {
      let inString = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'") inString = !inString;
        else if (!inString && ch === '-' && line[i + 1] === '-') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}

export function summarizeSchema(sql: string): SchemaSummary {
  const text = stripLineComments(sql);
  const tables: Record<string, string[]> = {};
  const tableRe = /CREATE\s+TABLE\s+dbo\.(\w+)\s*\(([\s\S]*?)\n\);/g;
  for (const m of text.matchAll(tableRe)) {
    const columns: string[] = [];
    for (const raw of m[2].split('\n')) {
      const line = raw.trim();
      if (!line || /^CONSTRAINT\b/i.test(line)) continue;
      const col = /^(\w+)\s+(?:INT|BIGINT|SMALLINT|TINYINT|BIT|DECIMAL|NVARCHAR|VARCHAR|CHAR|DATE|DATETIME2)\b/i.exec(line);
      if (col) columns.push(col[1]);
    }
    tables[m[1]] = columns;
  }
  const names = (re: RegExp) => [...text.matchAll(re)].map((x) => x[1]);
  return {
    tables,
    check: names(/CONSTRAINT\s+(\w+)\s+CHECK\b/gi),
    foreignKey: names(/CONSTRAINT\s+(\w+)\s+FOREIGN\s+KEY\b/gi),
    unique: [...names(/CONSTRAINT\s+(\w+)\s+UNIQUE\b/gi), ...names(/CREATE\s+UNIQUE\s+(?:NONCLUSTERED\s+|CLUSTERED\s+)?INDEX\s+(\w+)/gi)],
  };
}
