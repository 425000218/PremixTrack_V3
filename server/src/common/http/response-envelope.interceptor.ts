// Gói mọi kết quả thành công vào { success, message, data, meta } (GV-07). Lỗi do HttpExceptionFilter gói.
import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { toSuccess, type ApiSuccess } from './api-response.js';

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<ApiSuccess<unknown>> {
    return next.handle().pipe(map((result: unknown) => toSuccess(result)));
  }
}
