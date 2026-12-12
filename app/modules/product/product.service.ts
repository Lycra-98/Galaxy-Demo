import { Injectable } from '@nestjs/common';
import { DatabaseProvider } from '@Lycra-98/galaxy/dist/extend/database.provider';

/** knex 实例形状（可调用 + 带 fn），与 user.service.ts 同一个理由。 */
type KnexLike = ((table: string) => any) & {
  fn: { now(): unknown };
};

/** 数据库行（demo_product 的原始列）。 */
export interface ProductRow {
  id: number;
  name: string;
  price: string | number;
  status: string;
  created_at?: Date | string | null;
  updated_at?: Date | string | null;
}

/** 对外的商品对象。 */
export interface ProductDTO {
  id: number;
  name: string;
  price: number;
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ListProductInput {
  name?: string;
  status?: string;
  page?: string;
  size?: string;
}

const TABLE = 'demo_product';
const STATUS_LIST = ['在售', '下架'];

/**
 * ProductService —— 从 1.0 的 `app/service/product.js` 完整迁来。
 *
 * 1.0 用 `app.database`（knex 实例），这里注入框架的 DatabaseProvider。
 * 方法全部 async，控制器里要 await。
 */
@Injectable()
export class ProductService {
  constructor(private readonly databaseProvider: DatabaseProvider) {}

  private db(): KnexLike {
    const instance = this.databaseProvider.getInstance();
    if (!instance) {
      throw new Error('数据库未初始化：请检查 config 的 db 配置');
    }
    return instance as KnexLike;
  }

  /**
   * 数据库行 → 前端对象。
   *
   * 注意 `price: Number(row.price)`：mysql2 把 DECIMAL 读成**字符串**（为了不丢精度），
   * 不转的话 schema 里 tableOption.toFixed 会拿到字符串。
   */
  toDTO(row: ProductRow | null): ProductDTO | null {
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      name: row.name,
      price: Number(row.price),
      status: row.status,
      createdAt: formatDateTime(row.created_at),
      updatedAt: formatDateTime(row.updated_at),
    };
  }

  async list(
    input: ListProductInput = {},
  ): Promise<{ total: number; list: (ProductDTO | null)[] }> {
    const { name, status, page, size } = input;
    const query = this.db()(TABLE);

    if (name) {
      query.where('name', 'like', `%${name}%`);
    }
    if (status) {
      query.where('status', status);
    }

    const [{ total }] = await query.clone().count({ total: '*' });

    const p = page && Number(page) > 0 ? Number(page) : 1;
    const s = size && Number(size) > 0 ? Number(size) : 50;

    const rows = (await query
      .clone()
      .select('*')
      .orderBy('id', 'asc')
      .limit(s)
      .offset((p - 1) * s)) as ProductRow[];

    return {
      total: Number(total),
      list: rows.map((row) => this.toDTO(row)),
    };
  }

  /** 详情（返回 DTO）。 */
  async find(id: number | string): Promise<ProductDTO | null> {
    const row = await this.db()(TABLE).where('id', Number(id)).first();
    return this.toDTO((row as ProductRow) || null);
  }

  /** 原始行（含下划线字段），给内部用。 */
  async findRaw(id: number | string): Promise<ProductRow | null> {
    const row = await this.db()(TABLE).where('id', Number(id)).first();
    return (row as ProductRow) || null;
  }

  async create(
    input: Record<string, any> = {},
  ): Promise<{ error?: string; row?: ProductDTO | null }> {
    if (!input.name) {
      return { error: '商品名称不能为空' };
    }

    const [insertId] = await this.db()(TABLE).insert({
      name: input.name,
      price:
        input.price === undefined || input.price === null || input.price === ''
          ? 0
          : Number(input.price),
      status: STATUS_LIST.includes(input.status) ? input.status : '在售',
    });

    return { row: await this.find(insertId) };
  }

  async update(
    id: number | string,
    input: Record<string, any> = {},
  ): Promise<{ error?: string; row?: ProductDTO | null }> {
    const exists = await this.findRaw(id);
    if (!exists) {
      return { error: `商品不存在: ${id}` };
    }

    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) {
      patch.name = input.name;
    }
    if (
      input.price !== undefined &&
      input.price !== null &&
      input.price !== ''
    ) {
      patch.price = Number(input.price);
    }
    if (input.status !== undefined && STATUS_LIST.includes(input.status)) {
      patch.status = input.status;
    }

    if (Object.keys(patch).length) {
      await this.db()(TABLE).where('id', Number(id)).update(patch);
    }

    return { row: await this.find(id) };
  }

  async remove(id: number | string): Promise<boolean> {
    const affected = await this.db()(TABLE).where('id', Number(id)).del();
    return affected > 0;
  }
}

/** 与 user.service.ts 里同名的辅助函数：统一成 'YYYY-MM-DD HH:mm:ss'。 */
function formatDateTime(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}
