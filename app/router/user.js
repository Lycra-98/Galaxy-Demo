/**
 * 人员管理路由
 *
 * 都在 /api/proj/ 下：命中框架 projectHandler，缺 proj_key 头返回 446；
 * 同时命中 app/middleware/auth.js，未登录返回 40100。
 */
module.exports = (app, router) => {
    const { user: userController } = app.controller;

    router.get('/api/proj/user/list', userController.getList.bind(userController));
    router.get('/api/proj/user', userController.get.bind(userController));
    router.post('/api/proj/user', userController.create.bind(userController));
    router.put('/api/proj/user', userController.update.bind(userController));
    router.delete('/api/proj/user', userController.remove.bind(userController));
    router.post('/api/proj/user/reset_password', userController.resetPassword.bind(userController));
};
