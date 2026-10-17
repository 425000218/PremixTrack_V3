// Use case: các giá trị Category của nguyên liệu cho ô lọc (BR-32; plan TASK-B03 E3). A5: mọi người đã đăng nhập.
import { Inject, Injectable } from '@nestjs/common';
import { CATALOG_REPOSITORY, type CatalogRepository } from '../ports.js';

@Injectable()
export class ListMaterialCategoriesService {
  constructor(@Inject(CATALOG_REPOSITORY) private readonly catalog: CatalogRepository) {}

  execute(): Promise<string[]> {
    return this.catalog.listMaterialCategories();
  }
}
