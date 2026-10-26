/**
 * 页面登录校验
 *
 * 只保护 /view/dashboard 及其子路由（比如 /view/dashboard/schema?key=product）。
 * 未登录直接 302 到 /view/login，并把原始地址放进 redirect 参数，登录后跳回来。
 *
 * /view/login、/view/page1、/view/page2 不拦。
 *
 * 注意 currentUser 是 async 的（要回 MySQL 查用户），必须 await。
 */
const LOGIN_PATH = '/view/login';

module.exports = (app) => {
    return async (ctx, next) => {
        const path = ctx.path;

        // 只拦 dashboard 页
        if (path.indexOf('/view/dashboard') !== 0) {
            return await next();
        }

        const { auth: authService } = app.service;

        const user = await authService.currentUser(ctx);
        if (!user) {
            const redirect = encodeURIComponent(ctx.originalUrl || path);
            ctx.status = 302;
            ctx.redirect(`${LOGIN_PATH}?redirect=${redirect}`);
            return;
        }

        await next();
    };
};
