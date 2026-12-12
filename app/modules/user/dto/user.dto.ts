import { IsNumber, IsOptional, IsString } from 'class-validator';

/**
 * 人员管理的 6 组入参 —— 全部对照 1.0 的 `app/router-schema/user.js`。
 *
 * 一个文件放多个 DTO 而不是每个一间文件（框架的 project 模块是分开的）：
 *   这 6 个类加起来不到 90 行，且同属「人员管理」一个接口族，
 *   放一起看对照关系最清楚。也不违反「禁止 index.ts 桶文件」的约定。
 *
 * ⚠️ 两类 id 的类型**故意不同**，别统一：
 *   query 里的 id 是 **string** —— 1.0 的 schema 注释写得很明确：
 *     「query 里的值都是字符串，所以 id/page/size 要声明成 string，
 *       声明成 number 会被 Ajv 直接判失败（442）」
 *   body 里的 id 是 **number** —— 1.0 声明的就是 `{ id: { type: 'number' } }`，
 *     传 `{"id":"1"}` 会被判 442。
 */

// ── GET /api/proj/user/list ───────────────────────────────────────────────
// 1.0 schema: query 里 username/role/status/page/size 全 string，无 required
export class ListUserQueryDto {
  /** 搜索框字段，服务层当「账号或姓名的模糊关键字」用。 */
  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  role?: string;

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

// ── GET /api/proj/user ────────────────────────────────────────────────────
// 1.0 schema: query id 必填，且是 string
export class GetUserQueryDto {
  @IsString()
  id!: string;
}

// ── POST /api/proj/user ───────────────────────────────────────────────────
// 1.0 schema: body username 必填；name/role/status/password 可选，全 string
export class CreateUserDto {
  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

// ── PUT /api/proj/user ────────────────────────────────────────────────────
// 1.0 schema: body id 必填且是 **number**；name/role/status 可选 string
export class UpdateUserDto {
  @IsNumber()
  id!: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

// ── DELETE /api/proj/user ─────────────────────────────────────────────────
// 1.0 schema: body id 必填且是 **number**
export class DeleteUserDto {
  @IsNumber()
  id!: number;
}

// ── POST /api/proj/user/reset_password ────────────────────────────────────
// 1.0 schema: body id 必填且是 **number**；password 可选 string
export class ResetPasswordDto {
  @IsNumber()
  id!: number;

  @IsOptional()
  @IsString()
  password?: string;
}
