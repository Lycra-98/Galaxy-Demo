/**
 * 业务 Controller —— schema 驱动 CRUD 的后端对端
 *
 * 前端调用链（全部由框架提供，业务不写一行前端代码）：
 *   schema-table.vue   GET    /api/proj/product/list?page=1&size=50&name=&status=
 *   detail-panel.vue   GET    /api/proj/product?id=1
 *   create-form.vue    POST   /api/proj/product
 *   edit-form.vue      PUT    /api/proj/product
 *   table-panel.vue    DELETE /api/proj/product
 *
 * 框架侧对应：
 *   elpis-core/loader/controller.js  扫 cwd/app/controller/**\/*.js，挂到 app.controller.<文件名>
 *   约定：export 一个 (app) => class 的工厂；继承框架导出的 Controller.Base
 *
 * 两个约定必须遵守：
 *   ① 路径以 /api/proj/ 开头 → 命中 projectHandler，缺 proj_key 头返回 446
 *   ② 返回包是 { success, data, metadata }；列表总数放 metadata.total
 *      （schema-table.vue 读的是 res.metadata.total）
 */
const { Controller } = require('elpis');

module.exports = (app) => {
    // 注意：Controller.Base 是工厂函数 (app) => class，必须调用一次拿到类
    const BaseController = Controller.Base(app);

    return class ProductController extends BaseController {
        /** 列表 */
        async getList(ctx) {
            const { name, status, page, size } = ctx.request.query;
            const { product: productService } = app.service;

            const { total, list } = productService.list({
                name: name || undefined,
                status: status || undefined,
                page: page ? Number(page) : undefined,
                size: size ? Number(size) : undefined
            });

            this.success(ctx, list, { total, projKey: ctx.projKey });
        }

        /** 详情 */
        async get(ctx) {
            const { id } = ctx.request.query;
            const { product: productService } = app.service;

            const row = productService.find(id);
            if (!row) {
                this.fail(ctx, `商品不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, row);
        }

        /** 新增 */
        async create(ctx) {
            const { product: productService } = app.service;
            this.success(ctx, productService.create(ctx.request.body || {}));
        }

        /** 修改 */
        async update(ctx) {
            const { product: productService } = app.service;
            const body = ctx.request.body || {};

            const row = productService.update(body.id, body);
            if (!row) {
                this.fail(ctx, `商品不存在: ${body.id}`, 40401);
                return;
            }

            this.success(ctx, row);
        }

        /** 删除 */
        async remove(ctx) {
            const { product: productService } = app.service;
            const { id } = ctx.request.body || {};

            if (!productService.remove(id)) {
                this.fail(ctx, `商品不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, { id });
        }
    };
};
