// Xóa cache đọc sau MỌI request ghi (POST, PUT, PATCH, DELETE) để số trên màn hình luôn mới ngay sau khi bấm: nạp file, kéo ERP,
// đề xuất lên lịch, tạo/duyệt đề nghị, khớp TO, khóa hàng, nhu cầu tháng, ngưỡng, cấu hình... Không cần liệt kê từng API nên API ghi
// thêm sau này cũng tự được tính.
// Xóa cả khi request ghi LỖI: một số thao tác có thể đã ghi một phần trước khi báo lỗi; xóa thừa chỉ làm lần đọc sau chậm hơn, không sai.
// Chạy trước khi phản hồi được gửi nên request đọc mà trình duyệt gửi ngay sau đó đã thấy dữ liệu mới.
import { Inject, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { tap, type Observable } from 'rxjs';
import { ReadCacheRegistry } from './read-cache-registry.js';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function isWriteMethod(method: string | undefined): boolean {
  return method !== undefined && WRITE_METHODS.has(method.toUpperCase());
}

@Injectable()
export class InvalidateReadCacheInterceptor implements NestInterceptor {
  constructor(@Inject(ReadCacheRegistry) private readonly registry: ReadCacheRegistry) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http' || !isWriteMethod(context.switchToHttp().getRequest<Request>().method)) return next.handle();
    const invalidate = () => this.registry.invalidateAll();
    return next.handle().pipe(tap({ next: invalidate, complete: invalidate, error: invalidate }));
  }
}
