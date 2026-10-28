import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service';
import { IS_PUBLIC_KEY } from './public.decorator';

/** 请求对象里本守卫用到的字段。 */
interface AuthRequest {
  path?: string;
  url?: string;
  originalUrl?: string;
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  /** 通过校验后挂上去的当前用户，控制器可用 @Req() 读（对照 1.0 的 ctx.currentUser）。 */
  currentUser?: unknown;
}

/** 只用到 redirect，最小接口。 */
interface RedirectResponse {
  redirect(status: number, url: string): void;
}

/**
 * 页面重定向用的内部异常。
 *
 * 为什么需要它：Guard 的返回值只能是 true/false。
 *   · 返回 false → Nest 会抛 ForbiddenException(403)，那是 HTTP 403，
 *     与本项目「HTTP 一律 200 + 业务码」的约定不符，而且对页面来说应该是 302。
 *   · 所以这里**先自己写 302 响应**，再抛一个异常把请求"截停"。
 * 响应已经写出去了，所以 AllExceptionsFilter 开头有一句
 *   `if (response.headersSent) return;`
 * 直接返回、不再二次写响应（否则会报 Cannot set headers after they are sent）。
 */
class PageRedirectedException extends Error {
  constructor(url: string) {
    super(`redirected to ${url}`);
    this.name = 'PageRedirectedException';
  }
}

/**
 * AuthTokenGuard —— 对照 Koa 1.0 的登录态校验（demo 的 `app/middleware/auth.js`
 * 与 `app/middleware/page-auth.js` 两个中间件合起来的行为）。
 *
 * 1.0 的 API 侧（auth.js）：
 *   PROTECTED_PREFIX = ['/api/proj/', '/api/auth/profile']
 *   未登录 → HTTP 200 + { success:false, message:'未登录或登录已过期', code:40100 }
 *   通过   → ctx.currentUser = user
 *
 * 1.0 的页面侧（page-auth.js）：
 *   只拦 /view/dashboard*
 *   未登录 → 302 /view/login?redirect=<encodeURIComponent(originalUrl)>
 *
 * ── 本实现与 1.0 的一处刻意差异（已与需求方确认）──
 *   1.0 是「黑名单式」（只保护列出的前缀），这里是「白名单式」（默认全保护，
 *   只有 WHITE_LIST 里的三条豁免）。所以：
 *     /api/project*、/view/page1、/view/page2  **现在也需要登录**
 *   这是更安全的口径（新增接口默认受保护，不会因为忘了加前缀而裸奔）。
 *
 * ── 响应口径（按 1.0，不采用 50000）──
 *   未登录 API：HTTP 200 + { success:false, message:'未登录或登录已过期', code:40100 }
 *   未登录页面：302 → /view/login?redirect=<原 URL>
 *   注意 1.0 的参数名是 `redirect`（前端 login.vue 读的就是它），不是 callback。
 *
 * ── 为什么不写在各个 Controller 上 ──
 *   逐个 @UseGuards 有三个坑：
 *     ① 漏写一个就裸奔，而且不会报错；
 *     ② 新增接口必须记得加，属于「靠纪律保证安全」；
 *     ③ 页面（ViewController）与 API 混合，逐个挂会产生两套逻辑。
 *   所以由 AuthModule 提供 APP_GUARD，全局一次生效。
 *
 * ── 为什么不在 Controller 里再写一份 resolveToken ──
 *   token 的取法（Authorization 头 → Cookie 兜底）、jwt.verify、回查 MySQL
 *   全部在 AuthService.currentUser 里。守卫只负责「判定」，不重复实现。
 */
@Injectable()
export class AuthTokenGuard implements CanActivate {
  /**
   * 免登录白名单 —— 只照抄 1.0 的公开面。
   *
   * ⚠️ 三条，不要扩：
   *   /view/login       登录页本身（不豁免会导致「跳登录页 → 又被拦」的死循环）
   *   /api/auth/login   登录接口（没登录才能登录）
   *   /api/auth/logout  登出接口（token 可能已过期，登出必须能执行）
   *
   * 与施工单的一处偏差：施工单写的是 `/view/auth/login`，
   * 但本仓的登录页是 `/view/login`（entry.login.tpl / login.vue），
   * 写 `/view/auth/login` 会直接 404 → 登录不可达。所以用真实路径。
   */
  private static readonly WHITE_LIST = [
    '/view/login',
    '/api/auth/login',
    '/api/auth/logout',
  ];

  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // ① 声明式豁免：@Public()（与方法级白名单一致，但更不容易写错路径）
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<AuthRequest>();
    const path = resolvePath(request);

    // ② 路径白名单（页面只能靠这个，因为 ViewController 一个方法服务所有页面）
    if (AuthTokenGuard.WHITE_LIST.includes(path)) {
      return true;
    }

    // ③ 取当前用户：Cookie / Authorization → jwt.verify → 回查 MySQL
    const user = await this.authService.currentUser(
      firstHeader(request.headers.authorization),
      firstHeader(request.headers.cookie),
    );

    if (user) {
      // 对照 1.0 的 ctx.currentUser = user：控制器通过 @Req() 读它
      // （UserController.remove 的「不能删自己」就依赖这个）
      request.currentUser = user;
      return true;
    }

    // ④ 未登录：API 回业务码，页面走 302
    if (path.startsWith('/api/')) {
      throw new HttpException(
        {
          success: false,
          message: '未登录或登录已过期',
          code: 40100,
        },
        HttpStatus.OK,
      );
    }

    const response = http.getResponse<RedirectResponse>();
    const originalUrl =
      request.originalUrl || request.url || request.path || path;
    const target = `/view/login?redirect=${encodeURIComponent(originalUrl)}`;
    response.redirect(302, target);

    // 响应已写出，抛异常把请求截停（Filter 会因 headersSent 直接返回）
    throw new PageRedirectedException(target);
  }
}

/** 头值可能是数组（同名头重复），取第一个。 */
function firstHeader(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 取路径（去掉查询串）。 */
function resolvePath(request: AuthRequest): string {
  if (typeof request.path === 'string' && request.path.length > 0) {
    return request.path;
  }
  const url = request.url ?? '/';
  const queryIndex = url.indexOf('?');
  return queryIndex >= 0 ? url.slice(0, queryIndex) : url;
}
