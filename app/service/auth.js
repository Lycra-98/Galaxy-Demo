/**
 * 登录态服务：JWT 签发 / 校验 / Cookie 读写
 *
 * 为什么用 Cookie 而不是让前端传 Authorization：
 *   框架的 app/pages/common/curl.js 是框架代码，它只会给 /api/proj/* 加 proj_key，
 *   不会加 Authorization。用 HttpOnly Cookie 的话，axios 同源请求会自动带上，
 *   前端一行都不用改，dashboard 也能直接受保护。
 *   同时保留 Authorization: Bearer <token> 的支持，方便 Postman / curl 调。
 *
 * 注意 currentUser 是 async 的：每次都要回 MySQL 查一次用户，
 * 这样「账号被停用 / 被删除」能立刻生效，不用等 token 过期。
 */
const jwt = require('jsonwebtoken');
const { Service } = require('elpis');

const COOKIE_NAME = 'elpis_demo_token';

module.exports = (app) => {
    const BaseService = Service.Base(app);

    // 从业务配置里取密钥（config/config.default.js 的 jwt 段）
    const jwtConfig = (app.config && app.config.jwt) || {};
    const secret = jwtConfig.secret || 'elpis-demo-jwt-secret';
    const expiresIn = jwtConfig.expiresIn || '2h';
    const maxAge = 2 * 60 * 60 * 1000;

    return class AuthService extends BaseService {
        get cookieName() { return COOKIE_NAME; }

        /** 签发 token */
        sign(user) {
            return jwt.sign(
                { id: user.id, username: user.username, name: user.name, role: user.role },
                secret,
                { expiresIn }
            );
        }

        /** 校验 token，失败返回 null */
        verifyToken(token) {
            try {
                return jwt.verify(token, secret);
            } catch (error) {
                return null;
            }
        }

        /** 从请求里取 token：优先 Authorization 头，其次 Cookie */
        tokenFromCtx(ctx) {
            const authorization = ctx.headers.authorization || '';
            if (authorization.toLowerCase().indexOf('bearer ') === 0) {
                return authorization.slice(7).trim();
            }
            return ctx.cookies.get(COOKIE_NAME) || null;
        }

        /**
         * 取当前登录用户（回查 MySQL，保证停用/删除立刻生效）
         * @returns {Promise<object|null>} DTO 或 null
         */
        async currentUser(ctx) {
            const token = this.tokenFromCtx(ctx);
            if (!token) { return null; }

            const payload = this.verifyToken(token);
            if (!payload) { return null; }

            const { user: userService } = app.service;
            const row = await userService.find(payload.id);

            // 账号被删或已停用 → 视为未登录
            if (!row || row.status !== '启用') { return null; }

            return userService.toDTO(row);
        }

        setCookie(ctx, token) {
            ctx.cookies.set(COOKIE_NAME, token, {
                httpOnly: true,   // 前端 JS 读不到，防 XSS 偷 token
                sameSite: 'lax',
                path: '/',
                maxAge,
                signed: false,    // 不做签名，省掉 app.keys
                overwrite: true
            });
        }

        clearCookie(ctx) {
            ctx.cookies.set(COOKIE_NAME, '', {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                maxAge: 0,
                signed: false,
                overwrite: true
            });
        }
    };
};
