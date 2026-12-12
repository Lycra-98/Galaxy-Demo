import { Injectable } from '@nestjs/common';
import path from 'path';
import { DatabaseProvider } from '@Lycra-98/galaxy/dist/extend/database.provider';

/**
 * knex 实例的类型形状。
 *
 * 注意它是**可调用对象 + 若干属性**的组合（knex 本身就是一个函数）：
 *   db()(TABLE)      按表名起查询
 *   db().fn.now()    取数据库侧当前时间
 * 所以是「函数类型 & 带 fn 的对象」，少写 & 就会报 Property 'fn' does not exist。
 */
type KnexLike = ((table: string) => any) & {
  fn: { now(): unknown };
};

/** 数据库行（demo_user 的原始列，含 salt / password_hash）。 */
export interface UserRow {
  id: number;
  username: string;
  name: string;
  role: string;
  status: string;
  salt: string;
  password_hash: string;
  last_login_at?: Date | string | null;
  created_at?: Date | string | null;
}

/** 对外的用户对象（去掉 salt / password_hash）。 */
export interface UserDTO {
  id: number;
  username: string;
  name: string;
  role: string;
  status: string;
  lastLoginAt: string | null;
  createdAt: string | null;
}

/** 列表查询条件（与 1.0 controller 解构出来的字段一致）。 */
export interface ListUserInput {
  keyword?: string;
  role?: string;
  status?: string;
  page?: string;
  size?: string;
}

const TABLE = 'demo_user';

const ROLE_LIST = ['管理员', '普通用户'];
const STATUS_LIST = ['启用', '停用'];

/**
 * UserService —— 从 1.0 的 `app/service/user.js` 完整迁来。
 *
 * ⚠️ 施工单写「迁移 getByUsernameAndPassword」，但 **1.0 里没有这个方法**。
 *    实际登录校验链路是：
 *      verify(username, password)          ← AuthController 调的就是它
 *        ├─ findByUsername(username)       查行
 *        └─ passwordLib.verify(...)        scrypt + timingSafeEqual
 *    所以迁的是 verify / findByUsername。
 *
 * 依赖注入对照：
 *   1.0  `app.database`（框架 extend loader 挂的 knex 实例）
 *   Nest `DatabaseProvider.getInstance()`（框架 ExtendModule 提供的 Provider）
 *   1.0  `app.format.dateTime`
 *   Nest 本地实现 dateTime（纯函数，没必要为它注入一次）
 */
@Injectable()
export class UserService {
  /**
   * scrypt 密码库仍是业务仓的 CommonJS 文件（`app/lib/password.js`），用 require 拿。
   *
   * ⚠️ 路径必须基于 process.cwd()，**不能**写相对路径 `../../lib/password`：
   *   本文件编译到 `dist/modules/user/user.service.js`，
   *   相对往上两级会算成 `dist/lib/password` —— 那里没有这个文件（tsconfig 只编 modules）。
   */
  private readonly passwordLib = require(
    path.resolve(process.cwd(), 'app', 'lib', 'password'),
  ) as {
    verify(password: string, salt: string, hash: string): boolean;
    hash(password: string, salt: string): string;
    makeSalt(): string;
  };

  constructor(private readonly databaseProvider: DatabaseProvider) {}

  /** 取 knex 实例。未配置 db 时会抛 —— 这些接口本质上依赖数据库，不该静默。 */
  private db(): KnexLike {
    const instance = this.databaseProvider.getInstance();
    if (!instance) {
      throw new Error('数据库未初始化：请检查 config 的 db 配置');
    }
    return instance as KnexLike;
  }

  // ── 映射 ───────────────────────────────────────────────────────────────

  /** 数据库行 → 前端对象（去掉 salt / password_hash）。对照 1.0 的 toDTO。 */
  toDTO(row: UserRow | null): UserDTO | null {
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      username: row.username,
      name: row.name,
      role: row.role,
      status: row.status,
      lastLoginAt: formatDateTime(row.last_login_at),
      createdAt: formatDateTime(row.created_at),
    };
  }

  // ── 查询 ───────────────────────────────────────────────────────────────

  /** 列表（关键字模糊匹配账号或姓名）。 */
  async list(
    input: ListUserInput = {},
  ): Promise<{ total: number; list: (UserDTO | null)[] }> {
    const { keyword, role, status, page, size } = input;
    const query = this.db()(TABLE);

    if (keyword) {
      const k = String(keyword).trim();
      // 必须用函数形式的 where，否则 orWhere 会把前面的条件带偏（1.0 的注释原话）。
      // `this: any` 是必需的：knex 会把查询构建器作为 this 注入回调，
      // 不标注的话 TS 在 noImplicitThis 下报 TS2683（'this' implicitly has type 'any'）。
      query.where(function (this: any) {
        this.where('username', 'like', `%${k}%`).orWhere(
          'name',
          'like',
          `%${k}%`,
        );
      });
    }
    if (role) {
      query.where('role', role);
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
      .offset((p - 1) * s)) as UserRow[];

    return {
      total: Number(total),
      list: rows.map((row) => this.toDTO(row)),
    };
  }

  /** 原始行（含 salt / password_hash），给登录校验与详情用。 */
  async find(id: number | string): Promise<UserRow | null> {
    if (id === undefined || id === null || id === '') {
      return null;
    }
    const row = await this.db()(TABLE).where('id', Number(id)).first();
    return (row as UserRow) || null;
  }

  async findByUsername(username: unknown): Promise<UserRow | null> {
    const name = String(username || '').trim();
    if (!name) {
      return null;
    }
    const row = await this.db()(TABLE).where('username', name).first();
    return (row as UserRow) || null;
  }

  /**
   * 校验账号密码。
   * @returns 命中返回原始行（含 role/status），否则 null
   */
  async verify(username: unknown, password: unknown): Promise<UserRow | null> {
    const row = await this.findByUsername(username);
    if (!row) {
      return null;
    }
    const ok = this.passwordLib.verify(
      String(password ?? ''),
      row.salt,
      row.password_hash,
    );
    return ok ? row : null;
  }

  // ── 写入 ───────────────────────────────────────────────────────────────

  /** 新增。返回 { error } 或 { row }，与 1.0 的返回约定一致。 */
  async create(
    input: Record<string, any> = {},
  ): Promise<{ error?: string; row?: UserDTO | null }> {
    const username = String(input.username || '').trim();
    if (!username) {
      return { error: '账号不能为空' };
    }

    if (await this.findByUsername(username)) {
      return { error: `账号已存在: ${username}` };
    }

    const salt = this.passwordLib.makeSalt();

    try {
      const [insertId] = await this.db()(TABLE).insert({
        username,
        name: input.name || username,
        role: ROLE_LIST.includes(input.role) ? input.role : '普通用户',
        status: STATUS_LIST.includes(input.status) ? input.status : '启用',
        salt,
        password_hash: this.passwordLib.hash(
          input.password || '123456',
          salt,
        ),
      });

      return { row: this.toDTO(await this.find(insertId)) };
    } catch (error) {
      // username 上有唯一索引，并发下可能撞车
      if (error && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
        return { error: `账号已存在: ${username}` };
      }
      throw error;
    }
  }

  async update(
    id: number | string,
    input: Record<string, any> = {},
  ): Promise<{ error?: string; row?: UserDTO | null }> {
    const exists = await this.find(id);
    if (!exists) {
      return { error: `人员不存在: ${id}` };
    }

    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) {
      patch.name = input.name;
    }
    if (input.role !== undefined && ROLE_LIST.includes(input.role)) {
      patch.role = input.role;
    }
    if (input.status !== undefined && STATUS_LIST.includes(input.status)) {
      patch.status = input.status;
    }

    if (Object.keys(patch).length) {
      await this.db()(TABLE).where('id', Number(id)).update(patch);
    }

    return { row: this.toDTO(await this.find(id)) };
  }

  async remove(id: number | string): Promise<boolean> {
    const affected = await this.db()(TABLE).where('id', Number(id)).del();
    return affected > 0;
  }

  async resetPassword(
    id: number | string,
    password: string | undefined,
  ): Promise<boolean> {
    const exists = await this.find(id);
    if (!exists) {
      return false;
    }

    const salt = this.passwordLib.makeSalt();
    await this.db()(TABLE)
      .where('id', Number(id))
      .update({
        salt,
        password_hash: this.passwordLib.hash(password || '123456', salt),
      });

    return true;
  }

  /** 记录最近登录时间。 */
  async touchLogin(id: number): Promise<void> {
    await this.db()(TABLE)
      .where('id', Number(id))
      .update({ last_login_at: this.db().fn.now() });
  }
}

/**
 * 时间格式化 —— 从 demo 的 `app/extend/format.js` 原样搬来。
 *
 * MySQL 的 DATETIME 经 mysql2 出来是 Date 对象，直接丢给前端会变成 ISO 串；
 * 1.0 用 `app.format.dateTime` 统一成 'YYYY-MM-DD HH:mm:ss'，这里保持同样输出。
 */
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
