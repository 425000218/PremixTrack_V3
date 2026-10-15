// Mô tả Swagger cho gói phản hồi chung (GV-07, GV-12): { success: true, message, data: <model> } và gói lỗi.
// Dùng ở controller để tài liệu khớp hành vi thật của ResponseEnvelopeInterceptor / HttpExceptionFilter.
import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

/** Phản hồi thành công; `model` null = data là null. */
export function ApiEnvelope(status: number, description: string, model: Type<unknown> | null) {
  const data = model ? { $ref: getSchemaPath(model) } : { type: 'null', nullable: true };
  return applyDecorators(
    ...(model ? [ApiExtraModels(model)] : []),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['success', 'message', 'data'],
        properties: { success: { type: 'boolean', example: true }, message: { type: 'string' }, data },
      },
    }),
  );
}

/** Phản hồi lỗi { success: false, error: { code, message, details } }. */
export function ApiError(status: number, description: string, code: string) {
  return ApiResponse({
    status,
    description,
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: false },
        error: {
          type: 'object',
          properties: {
            code: { type: 'string', example: code },
            message: { type: 'string' },
            details: {
              type: 'array',
              items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } },
            },
          },
        },
      },
    },
  });
}
