/**
 * 业务全局中间件
 *
 * 框架侧：elpis-core/index.js 先加载「框架的 app/middleware.js」
 *（静态资源 / 模板引擎 / bodyParser / 四个校验中间件都在那里），
 * 再加载「本文件」，最后由 routerLoader 注册路由。
 *
 * 所以这里只需要追加业务自己的中间件，不用重复挂框架的。
 */
module.exports = (app) => {
    // 页面守卫：未登录访问 /view/dashboard 直接 302 到登录页
    app.use(app.middlewares.pageAuth);

    // 接口守卫：未登录访问 /api/proj/* 或 /api/auth/profile 返回 40100
    app.use(app.middlewares.auth);
};
