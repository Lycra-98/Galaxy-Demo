/**
 * 接口登录校验
 *
 * 框架侧：elpis-core/loader/middleware.js 扫 cwd/app/middleware/**\/*.js，
 * 挂在 app.middlewares.auth；再由本仓 app/middleware.js 挂到 Koa。
 *
 * 执行顺序（见 elpis-core/index.js）：
 *   框架中间件（static / nunjucks / bodyParser / errorHandler /
 *              apiSignVerify / apiParamsVerify / projectHandler）
 *   → 业务中间件（本文件 + pageAuth）
 *   → router
 *
 * 所以到这里时：签名已经验过（445）、参数已经校验过（442）、proj_key 已经取到（446）。
 *
 * 注意 currentUser 是 async 的（要回 MySQL 查用户），必须 await。
 */
const PROTECTED_PREFIX = [
    '/api/proj/',       // 所有业务接口（商品、人员…）
    '/api/auth/profile' // 当前用户信息
];

module.exports = (app) => {
    return async (ctx, next) => {
        const path = ctx.path;

        const needAuth = PROTECTED_PREFIX.some(prefix =>
            prefix.endsWith('/') ? path.indexOf(prefix) === 0 : path === prefix
        );

        if (!needAuth) {
            return await next();
        }

        const { auth: authService } = app.service;
        const user = await authService.currentUser(ctx);

        if (!user) {
            ctx.status = 200;
            ctx.body = {
                success: false,
                message: '未登录或登录已过期',
                code: 40100
            };
            return;
        }

        // 传给 controller 用（app/controller/user.js 删除时会用到）
        ctx.currentUser = user;

        await next();
    };
};
