import { IsNumber, IsOptional, IsString } from 'class-validator';

/**
 * 商品接口的 5 组入参 —— 全部对照 1.0 的 `app/router-schema/product.js`。
 *
 * ⚠️ 两类 id 的类型故意不同，别统一：
 *   query 的 id 是 **string**（query 里的值天然是字符串）
 *   body  的 id 是 **number**（1.0 声明 `{ id: { type: 'number' } }`，传 "1" 会 442）
 */

// ── GET /api/proj/product/list ────────────────────────────────────────────
// 1.0 schema: query name/status/page/size 全 string，无 required
export class ListProductQueryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  size?: string;
}

// ── GET /api/proj/product ─────────────────────────────────────────────────
// 1.0 schema: query id 必填，且是 string
export class GetProductQueryDto {
  @IsString()
  id!: string;
}

// ── POST /api/proj/product ────────────────────────────────────────────────
// 1.0 schema: body name 必填 string；price 可选 **number**；status 可选 string
export class CreateProductDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

// ── PUT /api/proj/product ─────────────────────────────────────────────────
// 1.0 schema: body id 必填 number；name 可选 string；price 可选 number；status 可选 string
export class UpdateProductDto {
  @IsNumber()
  id!: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

// ── DELETE /api/proj/product ──────────────────────────────────────────────
// 1.0 schema: body id 必填 number
export class DeleteProductDto {
  @IsNumber()
  id!: number;
}
