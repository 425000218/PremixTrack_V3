// Lớp 3: kiểm kết nối SQL Server. Chỉ đọc tên DB và mức tương thích, không đọc dữ liệu nghiệp vụ nên không cần SP.
import { Inject, Injectable } from '@nestjs/common';
import { DatabaseConnection } from '../../../database/database-connection.js';
import type { DatabaseHealth, HealthRepository } from '../ports.js';

@Injectable()
export class SqlHealthRepository implements HealthRepository {
  constructor(@Inject(DatabaseConnection) private readonly db: DatabaseConnection) {}

  checkDatabase(): Promise<DatabaseHealth> {
    return this.db.probe();
  }
}
