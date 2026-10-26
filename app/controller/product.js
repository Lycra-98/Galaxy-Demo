/**
 * 商品 Controller —— schema 驱动 CRUD 的后端对端
 *
 * 前端调用链（全部由框架提供，业务不写一行前端代码）：
 *   schema-table.vue   GET    /api/proj/product/list?page=1&size=50&name=&status=
 *   detail-panel.vue   GET    /api/proj/product?id=1
 *   create-form.vue    POST   /api/proj/product
 *   edit-form.vue      PUT    /api/proj/product
 *   table-panel.vue    DELETE /api/proj/product
 *
 * 数据已落 MySQL（demo_product），service 层方法都是 async，所以这里必须 await。
 */
const { Controller } = require('elpis');

module.exports = (app) => {
    const BaseController = Controller.Base(app);

    return class ProductController extends BaseController {
        /** 列表 */
        async getList(ctx) {
            const { name, status, page, size } = ctx.request.query;
            const { product: productService } = app.service;

            const { total, list } = await productService.list({
                name: name || undefined,
                status: status || undefined,
                page,
                size
            });

            this.success(ctx, list, { total, projKey: ctx.projKey });
        }

        /** 详情 */
        async get(ctx) {
            const { id } = ctx.request.query;
            const { product: productService } = app.service;

            const row = await productService.find(id);
            if (!row) {
                this.fail(ctx, `商品不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, row);
        }

        /** 新增 */
        async create(ctx) {
            const { product: productService } = app.service;

            const { error, row } = await productService.create(ctx.request.body || {});
            if (error) {
                this.fail(ctx, error, 40001);
                return;
            }

            this.success(ctx, row);
        }

        /** 修改 */
        async update(ctx) {
            const { product: productService } = app.service;
            const body = ctx.request.body || {};

            const { error, row } = await productService.update(body.id, body);
            if (error) {
                this.fail(ctx, error, 40401);
                return;
            }

            this.success(ctx, row);
        }

        /** 删除 */
        async remove(ctx) {
            const { product: productService } = app.service;
            const { id } = ctx.request.body || {};

            if (!await productService.remove(id)) {
                this.fail(ctx, `商品不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, { id });
        }
    };
};
