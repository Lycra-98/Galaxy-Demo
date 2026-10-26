/**
 * 业务路由
 *
 * 框架侧对应：elpis-core/loader/router.js
 *   扫 cwd/app/router/**\/*.js，执行 (app, router) => {...}
 *   路由最后会 router.routes() / allowedMethods() 挂到 Koa
 *
 * 参数校验不在这里做：由框架全局的 apiParamsVerify 按 router-schema 统一校验（442）
 */
module.exports = (app, router) => {
    const { product: productController } = app.controller;

    router.get('/api/proj/product/list', productController.getList.bind(productController));
    router.get('/api/proj/product', productController.get.bind(productController));
    router.post('/api/proj/product', productController.create.bind(productController));
    router.put('/api/proj/product', productController.update.bind(productController));
    router.delete('/api/proj/product', productController.remove.bind(productController));
};
