// Nơi tạo và xóa mọi cache đọc của ứng dụng. Interceptor ghi (invalidate-read-cache.interceptor.ts) gọi invalidateAll() sau mỗi request
// ghi; đường ghi không qua HTTP (nếu sau này có job, kéo ERP tự động) cũng phải gọi invalidateAll(). TTL lấy từ POSITION_CACHE_TTL_MS.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, DEFAULT_POSITION_CACHE_TTL_MS, type AppConfig } from '../../config/configuration.js';
import { ReadCache } from './read-cache.js';

@Injectable()
export class ReadCacheRegistry {
  private readonly logger = new Logger('ReadCache');
  private readonly caches: ReadCache<unknown>[] = [];
  readonly ttlMs: number;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.ttlMs = config.get<AppConfig>(APP_CONFIG)?.positionCacheTtlMs ?? DEFAULT_POSITION_CACHE_TTL_MS;
    if (this.ttlMs === 0) this.logger.log('Cache vị thế TẮT (POSITION_CACHE_TTL_MS=0)');
  }

  create<V>(maxEntries: number): ReadCache<V> {
    const cache = new ReadCache<V>({ ttlMs: this.ttlMs, maxEntries });
    this.caches.push(cache as ReadCache<unknown>);
    return cache;
  }

  /** Xóa toàn bộ cache đọc: dữ liệu vừa đổi nên lần đọc kế tiếp phải tính lại. */
  invalidateAll(): void {
    for (const c of this.caches) c.clear();
  }
}
