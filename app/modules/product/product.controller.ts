import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { BaseController } from '@Lycra-98/galaxy/dist/common/base/base.controller';
import { ProductService } from './product.service';
import {
  CreateProductDto,
  DeleteProductDto,
  GetProductQueryDto,
  ListProductQueryDto,
  UpdateProductDto,
} from './dto/product.dto';

/** `projKey` 由框架 ProjKeyInterceptor 挂上来（对照 1.0 的 ctx.projKey）。 */
interface ProjRequest {
  projKey?: string;
}

/**
 * ProductController —— 从 1.0 的 `app/controller/product.js` + `app/router/product.js` 迁来。
 *
 * 路径一个字不能变（1.0 router 原文）：
 *   GET    /api/proj/product/list?page=1&size=50&name=&status=
 *   GET    /api/proj/product?id=1
 *   POST   /api/proj/product
 *   PUT    /api/proj/product
 *   DELETE /api/proj/product
 *
 * 前端调用链（框架提供，业务不写前端代码）：
 *   schema-table.vue  → list   detail-panel.vue → get
 *   create-form.vue   → create edit-form.vue    → update
 *   table-panel.vue   → remove
 *
 * @HttpCode(200)：Nest 的 @Post 默认 201，1.0 全是 200。
 */
@Controller('api/proj/product')
export class ProductController extends BaseController {
  constructor(private readonly productService: ProductService) {
    super();
  }

  /** 列表。metadata 带 total 与 projKey，与 1.0 的 success(ctx, list, {total, projKey}) 一致。 */
  @Get('list')
  async getList(
    @Query() query: ListProductQueryDto,
    @Req() req: ProjRequest,
  ) {
    const { total, list } = await this.productService.list({
      name: query.name || undefined,
      status: query.status || undefined,
      page: query.page,
      size: query.size,
    });

    return this.success(list, { total, projKey: req.projKey });
  }

  /** 详情。不存在 → 40401（1.0 原文案 `商品不存在: ${id}`）。 */
  @Get()
  async get(@Query() query: GetProductQueryDto) {
    const row = await this.productService.find(query.id);
    if (!row) {
      return this.fail(`商品不存在: ${query.id}`, 40401);
    }

    return this.success(row);
  }

  /** 新增。名称缺失等业务校验 → 40001。 */
  @Post()
  @HttpCode(200)
  async create(@Body() dto: CreateProductDto) {
    const { error, row } = await this.productService.create(dto);
    if (error) {
      return this.fail(error, 40001);
    }

    return this.success(row);
  }

  /** 修改。 */
  @Put()
  async update(@Body() dto: UpdateProductDto) {
    const { error, row } = await this.productService.update(dto.id, dto);
    if (error) {
      return this.fail(error, 40401);
    }

    return this.success(row);
  }

  /** 删除。 */
  @Delete()
  async remove(@Body() dto: DeleteProductDto) {
    if (!(await this.productService.remove(dto.id))) {
      return this.fail(`商品不存在: ${dto.id}`, 40401);
    }

    return this.success({ id: dto.id });
  }
}
