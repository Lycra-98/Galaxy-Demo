/**
 * 人员管理 Controller —— 数据落 MySQL（demo_user）
 *
 * 接口（都在 /api/proj/ 下，命中框架 projectHandler，必须带 proj_key 请求头）：
 *   GET    /api/proj/user/list?username=&role=&status=&page=1&size=50
 *   GET    /api/proj/user?id=1
 *   POST   /api/proj/user                新增（username 必填）
 *   PUT    /api/proj/user                修改（id 必填）
 *   DELETE /api/proj/user                删除（id 必填）
 *   POST   /api/proj/user/reset_password { id, password }
 *
 * 全部由 app/middleware/auth.js 保护，未登录返回 40100。
 */
const { Controller } = require('elpis');

module.exports = (app) => {
    const BaseController = Controller.Base(app);

    return class UserController extends BaseController {
        /** 列表 */
        async getList(ctx) {
            const { username, role, status, page, size } = ctx.request.query;
            const { user: userService } = app.service;

            // 搜索框字段是 username，服务层按「模糊关键字」处理（账号或姓名）
            const { total, list } = await userService.list({
                keyword: username,
                role,
                status,
                page,
                size
            });

            this.success(ctx, list, { total, projKey: ctx.projKey });
        }

        /** 详情 */
        async get(ctx) {
            const { id } = ctx.request.query;
            const { user: userService } = app.service;

            const row = await userService.find(id);
            if (!row) {
                this.fail(ctx, `人员不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, userService.toDTO(row));
        }

        /** 新增 */
        async create(ctx) {
            const { user: userService } = app.service;

            const { error, row } = await userService.create(ctx.request.body || {});
            if (error) {
                this.fail(ctx, error, 40001);
                return;
            }

            this.success(ctx, row);
        }

        /** 修改 */
        async update(ctx) {
            const { user: userService } = app.service;
            const body = ctx.request.body || {};

            const { error, row } = await userService.update(body.id, body);
            if (error) {
                this.fail(ctx, error, 40401);
                return;
            }

            this.success(ctx, row);
        }

        /** 删除 */
        async remove(ctx) {
            const { user: userService } = app.service;
            const { id } = ctx.request.body || {};

            // 别把自己删了
            if (ctx.currentUser && Number(ctx.currentUser.id) === Number(id)) {
                this.fail(ctx, '不能删除当前登录账号', 40002);
                return;
            }

            if (!await userService.remove(id)) {
                this.fail(ctx, `人员不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, { id });
        }

        /** 重置密码 */
        async resetPassword(ctx) {
            const { user: userService } = app.service;
            const { id, password } = ctx.request.body || {};

            if (!await userService.resetPassword(id, password)) {
                this.fail(ctx, `人员不存在: ${id}`, 40401);
                return;
            }

            this.success(ctx, { id, reset: true });
        }
    };
};
