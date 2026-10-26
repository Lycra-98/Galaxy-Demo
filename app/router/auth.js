/**
 * 登录 / 登出路由
 *
 * 这四个接口都不在 /api/proj/ 下，所以不需要 proj_key 请求头。
 * 但都要过框架的 apiSignVerify（s_t + s_sign）。
 */
module.exports = (app, router) => {
    const { auth: authController } = app.controller;

    router.post('/api/auth/login', authController.login.bind(authController));
    router.post('/api/auth/logout', authController.logout.bind(authController));
    router.get('/api/auth/profile', authController.profile.bind(authController));
    router.get('/api/auth/check', authController.check.bind(authController));
};
