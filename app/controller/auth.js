/**
 * 登录 / 登出 / 当前用户
 *
 * 接口约定（沿用框架的 { success, data, metadata } 包）：
 *   POST /api/auth/login   { username, password } → { token, user }（同时下发 HttpOnly Cookie）
 *   POST /api/auth/logout  → 清 Cookie
 *   GET  /api/auth/profile → 当前登录用户（未登录 40100）
 *   GET  /api/auth/check   → { authed, user }，登录页用来判断是否已登录
 *
 * 账号数据在 MySQL（demo_user），所以校验和回查都是 async。
 * 所有 /api/* 都要过框架的 apiSignVerify（s_t + s_sign），
 * 前端用 $curl（$elpisCommon/curl.js）会自己算好签名。
 */
const { Controller } = require('elpis');

module.exports = (app) => {
    const BaseController = Controller.Base(app);

    return class AuthController extends BaseController {
        /** 登录 */
        async login(ctx) {
            const { username, password } = ctx.request.body || {};
            const { user: userService, auth: authService } = app.service;

            const row = await userService.verify(username, password);
            if (!row) {
                // 不区分「账号不存在」和「密码错误」，避免账号枚举
                app.logger.info(`[auth] login fail: ${username}`);
                this.fail(ctx, '用户名或密码错误', 40101);
                return;
            }

            if (row.status !== '启用') {
                app.logger.info(`[auth] login denied (disabled): ${row.username}`);
                this.fail(ctx, '账号已停用，请联系管理员', 40102);
                return;
            }

            const token = authService.sign(row);
            authService.setCookie(ctx, token);
            await userService.touchLogin(row.id);

            app.logger.info(`[auth] login ok: ${row.username}(${row.role})`);
            this.success(ctx, { token, user: userService.toDTO(row) });
        }

        /** 登出：无状态 JWT 只需客户端丢弃 token + 清 Cookie */
        async logout(ctx) {
            const { auth: authService } = app.service;
            const current = await authService.currentUser(ctx);
            authService.clearCookie(ctx);

            app.logger.info(`[auth] logout: ${current ? current.username : '(anonymous)'}`);
            this.success(ctx, { loggedOut: true });
        }

        /** 当前登录用户（受 auth 中间件保护） */
        async profile(ctx) {
            this.success(ctx, ctx.currentUser || null);
        }

        /** 登录态探测（不需要登录） */
        async check(ctx) {
            const { auth: authService } = app.service;
            const user = await authService.currentUser(ctx);
            this.success(ctx, { authed: !!user, user: user || null });
        }
    };
};
