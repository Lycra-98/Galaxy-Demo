/**
 * 业务 Service —— 纯内存数据，不依赖数据库
 *
 * 框架侧对应：
 *   elpis-core/loader/service.js  扫 cwd/app/service/**\/*.js，挂到 app.service.<文件名>
 *   约定：export 一个 (app) => class 的工厂；继承框架导出的 Service.Base
 */
const { Service } = require('elpis');

const STATUS = ['在售', '下架'];
const NAMES = ['机械键盘', '无线鼠标', '显示器', '降噪耳机', '摄像头', '显示器支架'];

// 造 24 条确定性数据（超过一页，能看出分页）
const SEED = Array.from({ length: 24 }, (_, i) => {
    const n = i + 1;
    return {
        id: n,
        name: `${NAMES[i % NAMES.length]}-${String(n).padStart(3, '0')}`,
        price: Number((49 + ((i * 37) % 900) + (i % 100) / 100).toFixed(2)),
        status: i % 5 === 0 ? '下架' : '在售'
    };
});

module.exports = (app) => {
    // 注意：Service.Base 是工厂函数 (app) => class，必须调用一次拿到类
    const BaseService = Service.Base(app);

    return class ProductService extends BaseService {
        constructor() {
            super();
            this.rows = SEED.map(row => ({ ...row }));
            this.nextId = SEED.length + 1;
        }

        list({ name, status, page, size } = {}) {
            let result = this.rows;

            if (name) {
                result = result.filter(row => row.name.includes(name));
            }
            if (status) {
                result = result.filter(row => row.status === status);
            }

            const p = page && page > 0 ? page : 1;
            const s = size && size > 0 ? size : 50;
            const start = (p - 1) * s;

            return {
                total: result.length,
                list: result.slice(start, start + s)
            };
        }

        find(id) {
            return this.rows.find(row => row.id === Number(id)) || null;
        }

        create(input) {
            const row = {
                id: this.nextId++,
                name: input.name,
                price: input.price === undefined ? 0 : input.price,
                status: input.status || '在售'
            };
            this.rows.unshift(row);
            return row;
        }

        update(id, input) {
            const row = this.find(id);
            if (!row) { return null; }

            if (input.name !== undefined) { row.name = input.name; }
            if (input.price !== undefined) { row.price = input.price; }
            if (input.status !== undefined) { row.status = input.status; }

            return row;
        }

        remove(id) {
            const index = this.rows.findIndex(row => row.id === Number(id));
            if (index < 0) { return false; }
            this.rows.splice(index, 1);
            return true;
        }
    };
};
