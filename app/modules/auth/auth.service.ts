import { Injectable } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { ConfigService } from '@Lycra-98/galaxy/dist/config/config.service';
import { UserService, UserDTO, UserRow } from '../user/user.service';

/** 只写本文件用到的两个方法，避免把 @types/express 拖进业务仓。 */
interface CookieResponse {
  cookie(name: string, value: string, options: Record<string, unknown>): void;
  clearCookie(name: string, options: Record<string, unknown>): void;
}

const COOKIE_NAME = 'elpis_demo_token';
const MAX_AGE = 2 * 60 * 60 * 1000;
const COOKIE_OPTIONS = {
  httpOnly: true, // 前端 JS 读不到，防 XSS 偷 token
  sameSite: 'lax' as const,
  path: '/',
};

/**
 * AuthService —— 从 1.0 的 `app/service/auth.js` 迁来（JWT 签发/校验 + Cookie 读写）。
 *
 * 1.0 用 koa 的 `ctx.cookies.get/set/clear`；Nest（Express）对应：
 *   写  → `res.cookie()` / `res.clearCookie()`（Express 5 内置）
 *   读  → **没有内置**。Express 的 `req.cookies` 依赖 cookie-parser 中间件，
 *         本项目没装（也不打算为它加依赖），所以这里手工解析 `cookie` 头。
 *
 * 为什么用 Cookie 而不是让前端传 Authorization：
 *   框架的 `app/pages/common/curl.js` 只会给 /api/proj/* 加 proj_key，
 *   不会加 Authorization。用 HttpOnly Cookie 的话 axios 同源请求自动带上，
 *   前端一行都不用改。同时仍然支持 `Authorization: Bearer <token>` 方便 curl/Postman。
 *
 * currentUser 每次都回查 MySQL —— 这样「账号被停用/被删除」立刻生效，不用等 token 过期。
 */
@Injectable()
export class AuthService {
  private readonly secret: string;
  private readonly expiresIn: string;

  /**
   * 密钥来源：`config.jwtSecreKey`（Nest 侧统一键，AuthTokenGuard 也读同一个）。
   *
   * 兜底顺序：
   *   ① get('jwtSecreKey')          —— 规范键
   *   ② get('jwt').secret           —— 1.0 时期的写法，兼容老配置
   *   ③ 内置默认值                  —— 三者都没有时也不至于崩（但生产不该走到这里）
   * 加密钥时**只改 config**，不要在代码里写死 —— 写死会让「换密钥」变成改代码 + 发版。
   */
  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
  ) {
    const jwtSecreKey = this.configService.get<string>('jwtSecreKey');
    const legacy =
      this.configService.get<{ secret?: string; expiresIn?: string }>('jwt') ??
      {};
    this.secret = jwtSecreKey || legacy.secret || 'elpis-demo-jwt-secret';
    this.expiresIn = legacy.expiresIn || '2h';
  }

  get cookieName(): string {
    return COOKIE_NAME;
  }

  /** 签发 token。 */
  sign(user: UserRow): string {
    return jwt.sign(
      {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
      this.secret,
      { expiresIn: this.expiresIn } as jwt.SignOptions,
    );
  }

  /** 校验 token，失败返回 null（不抛异常）。 */
  verifyToken(token: string): jwt.JwtPayload | string | null {
    try {
      return jwt.verify(token, this.secret);
    } catch {
      return null;
    }
  }

  /**
   * 从请求里取 token：优先 Authorization 头，其次 Cookie。
   * @param authorization 请求头原文（可能为空）
   * @param cookieHeader  请求头 cookie 原文（可能为空）
   */
  tokenFromRequest(
    authorization: string | undefined,
    cookieHeader: string | undefined,
  ): string | null {
    const auth = authorization || '';
    if (auth.toLowerCase().indexOf('bearer ') === 0) {
      return auth.slice(7).trim();
    }
    return readCookie(cookieHeader, COOKIE_NAME);
  }

  /**
   * 取当前登录用户（回查 MySQL，保证停用/删除立刻生效）。
   * @returns DTO 或 null
   */
  async currentUser(
    authorization: string | undefined,
    cookieHeader: string | undefined,
  ): Promise<UserDTO | null> {
    const token = this.tokenFromRequest(authorization, cookieHeader);
    if (!token) {
      return null;
    }

    const payload = this.verifyToken(token);
    if (!payload || typeof payload === 'string' || payload.id === undefined) {
      return null;
    }

    const row = await this.userService.find(payload.id as number);
    // 账号被删或已停用 → 视为未登录
    if (!row || row.status !== '启用') {
      return null;
    }

    return this.userService.toDTO(row);
  }

  setCookie(res: CookieResponse, token: string): void {
    res.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: MAX_AGE });
  }

  clearCookie(res: CookieResponse): void {
    // 1.0 是写空值 + maxAge: 0；Express 的 clearCookie 内部会设 expires 过去时间
    res.clearCookie(COOKIE_NAME, { ...COOKIE_OPTIONS });
  }
}

/** 从 `a=1; b=2` 形式的 Cookie 头里取一个值。 */
function readCookie(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) {
    return null;
  }
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const index = part.indexOf('=');
    if (index < 0) {
      continue;
    }
    const key = part.slice(0, index).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}
