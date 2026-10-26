/**
 * 商品 Service —— 数据落 MySQL（demo_product）
 *
 * 框架侧对应：
 *   elpis-core/loader/extend.js     app.database = knex(app.config.db)
 *   elpis-core/loader/service.js    扫 cwd/app/service/**\/*.js，挂到 app.service.product
 *
 * 所以这里直接用 app.database（knex 实例），不需要自己建连接池。
 * 方法全部 async：controller 里要 await。
 */
const { Service } = require('elpis');

const TABLE = 'demo_product';

const STATUS_LIST = ['在售', '下架'];

module.exports = (app) => {
    // Service.Base 是工厂函数 (app) => class，必须调用一次拿到类
    const BaseService = Service.Base(app);

    // 懒取：确保 extend 已经把 knex 挂到 app.database 上
    const db = () => app.database;

    /**
     * 数据库行 → 前端对象
     * 注意：mysql2 把 DECIMAL 读成字符串（为了不丢精度），要转成数字，
     * 否则 schema 里 tableOption.toFixed 会拿到字符串。
     */
    const toDTO = (row) => {
        if (!row) { return null; }

        return {
            id: row.id,
            name: row.name,
            price: Number(row.price),
            status: row.status,
            createdAt: app.format.dateTime(row.created_at),
            updatedAt: app.format.dateTime(row.updated_at)
        };
    };

    return class ProductService extends BaseService {
        async list({ name, status, page, size } = {}) {
            const query = db()(TABLE);

            if (name) { query.where('name', 'like', `%${name}%`); }
            if (status) { query.where('status', status); }

            const [{ total }] = await query.clone().count({ total: '*' });

            const p = page && Number(page) > 0 ? Number(page) : 1;
            const s = size && Number(size) > 0 ? Number(size) : 50;

            const rows = await query.clone()
                .select('*')
                .orderBy('id', 'asc')
                .limit(s)
                .offset((p - 1) * s);

            return {
                total: Number(total),
                list: rows.map(toDTO)
            };
        }

        async find(id) {
            const row = await db()(TABLE).where('id', Number(id)).first();
            return toDTO(row);
        }

        /** 原始行（含下划线字段），给内部用 */
        async findRaw(id) {
            return await db()(TABLE).where('id', Number(id)).first();
        }

        async create(input = {}) {
            if (!input.name) { return { error: '商品名称不能为空' }; }

            const [insertId] = await db()(TABLE).insert({
                name: input.name,
                price: input.price === undefined || input.price === null || input.price === '' ? 0 : Number(input.price),
                status: STATUS_LIST.includes(input.status) ? input.status : '在售'
            });

            return { row: await this.find(insertId) };
        }

        async update(id, input = {}) {
            const exists = await this.findRaw(id);
            if (!exists) { return { error: `商品不存在: ${id}` }; }

            const patch = {};
            if (input.name !== undefined) { patch.name = input.name; }
            if (input.price !== undefined && input.price !== null && input.price !== '') {
                patch.price = Number(input.price);
            }
            if (input.status !== undefined && STATUS_LIST.includes(input.status)) {
                patch.status = input.status;
            }

            if (Object.keys(patch).length) {
                await db()(TABLE).where('id', Number(id)).update(patch);
            }

            return { row: await this.find(id) };
        }

        async remove(id) {
            const affected = await db()(TABLE).where('id', Number(id)).del();
            return affected > 0;
        }
    };
};
