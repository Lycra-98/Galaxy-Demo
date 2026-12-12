import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { BaseController } from '@Lycra-98/galaxy/dist/common/base/base.controller';
import { LoggerProvider } from '@Lycra-98/galaxy/dist/extend/logger.provider';
import { AuthService } from './auth.service';
import { UserService } from '../user/user.service';
import { LoginDto } from './dto/login.dto';
import { Public } from './public.decorator';

/** 只用到 cookie 写入，最小接口。 */
interface CookieResponse {
  cookie(name: string, value: string, options: Record<string, unknown>): void;
  clearCookie(name: string, options: Record<string, unknown>): void;
}

/**
 * AuthController —— 从 1.0 的 `app/controller/auth.js` + `app/router/auth.js` 迁来。
 *
 * 继承框架的 BaseController（`elpis/dist/common/base/base.controller`）：
 *   success / fail 是框架统一响应外壳，**不要在业务仓再抄一份**。
 *   注意这里是 `extends` 而不是 `@Inject` —— 被继承的基类不需要进 providers。
 *
 * 本轮只迁两条（施工单范围）：
 *   POST /api/auth/login    { username, password } → { token, user }（同时下发 HttpOnly Cookie）
 *   POST /api/auth/logout   → 清 Cookie
 *
 * ⚠️ 与施工单的一处偏差（按 1.0 与前端实现）：
 *   施工单写 `@Get logout`，但 1.0 的路由是 `router.post('/api/auth/logout', ...)`，
 *   而且业务前端 `app/pages/widgets/header-container/user-panel.vue:33` 明确用
 *   `$curl({ url: '/api/auth/logout', method: 'post' })`。
 *   写成 @Get 会让退出登录直接 404。所以这里用 @Post。
 *   若确实需要 GET 语义，把下面 `@Post('logout')` 改成 `@Get('logout')` 即可（需同步改前端）。
 *
 * 未迁的两条（1.0 有、本轮不做，前端会 404）：
 *   GET /api/auth/profile  —— 依赖 demo 的 auth 中间件注入 ctx.currentUser
 *   GET /api/auth/check    —— 同上
 *   它们需要「登录态守卫」，属于 T6 后续拍（middleware/auth.js 的迁移）。
 *
 * 响应状态码：@HttpCode(200) 是必需的。
 *   Nest 对 @Post 的默认是 **201**，而 1.0 全是 200；不加这行前端拿到的状态码就变了。
 */
@Controller('api/auth')
export class AuthController extends BaseController {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly loggerProvider: LoggerProvider,
  ) {
    super();
  }

  /**
   * 登录。
   *
   * 入参校验交给框架的全局 ValidationPipe（DTO：`dto/login.dto.ts`）。
   * 缺字段 / 类型不对会在进入本方法**之前**被拦下，返回
   *   HTTP 200 + { success:false, code:442, message:'request validate fail: data should have required property ...' }
   * 所以方法体里不需要再判断「username 有没有传」—— 与 1.0 的 api-params-verify 一致。
   *
   * 三种业务失败分支与 1.0 逐条一致：
   *   校验不通过 → 40101 '用户名或密码错误'（不区分「账号不存在」与「密码错误」，避免账号枚举）
   *   账号停用   → 40102 '账号已停用，请联系管理员'
   *   成功       → 签发 token + 写 Cookie + 更新 last_login_at
   */
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: CookieResponse,
  ) {
    const { username, password } = dto;

    const row = await this.userService.verify(username, password);
    if (!row) {
      this.loggerProvider.info(`[auth] login fail: ${username}`);
      return this.fail('用户名或密码错误', 40101);
    }

    if (row.status !== '启用') {
      this.loggerProvider.info(`[auth] login denied (disabled): ${row.username}`);
      return this.fail('账号已停用，请联系管理员', 40102);
    }

    const token = this.authService.sign(row);
    this.authService.setCookie(res, token);
    await this.userService.touchLogin(row.id);

    this.loggerProvider.info(`[auth] login ok: ${row.username}(${row.role})`);
    return this.success({ token, user: this.userService.toDTO(row) });
  }

  /**
   * 登出：无状态 JWT 只需客户端丢弃 token + 清 Cookie。
   *
   * @Res({ passthrough: true }) —— 既要写 Cookie，又要让返回值走 Nest 的响应处理，
   * 所以必须 passthrough，否则返回值会被忽略、客户端收到空响应。
   */
  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Headers('authorization') authorization: string | undefined,
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) res: CookieResponse,
  ) {
    const current = await this.authService.currentUser(
      authorization,
      cookieHeader,
    );
    this.authService.clearCookie(res);

    this.loggerProvider.info(
      `[auth] logout: ${current ? current.username : '(anonymous)'}`,
    );
    return this.success({ loggedOut: true });
  }

  /**
   * 登录态探测 —— 对照 1.0 的 `AuthController.check`。
   *
   * 1.0 原文：
   *   async check(ctx) {
   *     const user = await authService.currentUser(ctx);
   *     this.success(ctx, { authed: !!user, user: user || null });
   *   }
   *
   * ⚠️ 必须 @Public()：登录页在**还没登录**时就要问它「我登录了吗」。
   *   不加的话全局 AuthTokenGuard 会先返回 40100，
   *   前端永远拿不到 authed:false，只能当作失败处理。
   *
   * 它自己不算 40100 —— 未登录是**正常结果**（authed:false），不是错误。
   */
  @Public()
  @Get('check')
  async check(
    @Headers('authorization') authorization: string | undefined,
    @Headers('cookie') cookieHeader: string | undefined,
  ) {
    const user = await this.authService.currentUser(
      authorization,
      cookieHeader,
    );

    return this.success({ authed: !!user, user: user || null });
  }

  /**
   * 当前登录用户 —— 对照 1.0 的 `AuthController.profile`。
   *
   * 1.0 里这条受 auth 中间件保护（PROTECTED_PREFIX 含 '/api/auth/profile'），
   * 所以这里**不加** @Public()：未登录会被全局守卫拦成 40100（与 1.0 一致）。
   *
   * 能走到方法体，说明守卫已通过并把当前用户挂在了 req.currentUser 上
   * （对照 1.0 的 ctx.currentUser）。
   */
  @Get('profile')
  profile(@Req() req: { currentUser?: unknown }) {
    return this.success(req.currentUser ?? null);
  }
}
