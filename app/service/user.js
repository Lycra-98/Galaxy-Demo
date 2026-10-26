/**
 * 人员 Service —— 数据落 MySQL（demo_user）
 *
 * 框架侧对应：
 *   elpis-core/loader/extend.js     app.database = knex(app.config.db)
 *   elpis-core/loader/service.js    扫 cwd/app/service/**\/*.js，挂到 app.service.user
 *
 * 密码不存明文：scrypt(password, salt) 派生 32 字节，
 * 校验用 timingSafeEqual，见 app/lib/password.js
 */
const { Service } = require('elpis');
const passwordLib = require('../lib/password');

const TABLE = 'demo_user';

const ROLE_LIST = ['管理员', '普通用户'];
const STATUS_LIST = ['启用', '停用'];

module.exports = (app) => {
    // Service.Base 是工厂函数 (app) => class，必须调用一次拿到类
    const BaseService = Service.Base(app);

    const db = () => app.database;

    return class UserService extends BaseService {
        /** 数据库行 → 前端对象（去掉 salt / password_hash） */
        toDTO(row) {
            if (!row) { return null; }

            return {
                id: row.id,
                username: row.username,
                name: row.name,
                role: row.role,
                status: row.status,
                lastLoginAt: app.format.dateTime(row.last_login_at),
                createdAt: app.format.dateTime(row.created_at)
            };
        }

        async list({ keyword, role, status, page, size } = {}) {
            const query = db()(TABLE);

            if (keyword) {
                const k = String(keyword).trim();
                // 注意要用函数形式的 where，否则 orWhere 会把前面的条件带偏
                query.where(function () {
                    this.where('username', 'like', `%${k}%`).orWhere('name', 'like', `%${k}%`);
                });
            }
            if (role) { query.where('role', role); }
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
                list: rows.map(row => this.toDTO(row))
            };
        }

        /** 原始行（含 salt / password_hash），给登录校验用 */
        async find(id) {
            if (id === undefined || id === null || id === '') { return null; }
            return await db()(TABLE).where('id', Number(id)).first() || null;
        }

        async findByUsername(username) {
            const name = String(username || '').trim();
            if (!name) { return null; }
            return await db()(TABLE).where('username', name).first() || null;
        }

        /**
         * 校验账号密码
         * @returns 命中返回原始行（含 role/status），否则 null
         */
        async verify(username, password) {
            const row = await this.findByUsername(username);
            if (!row) { return null; }

            return passwordLib.verify(password, row.salt, row.password_hash) ? row : null;
        }

        async create(input = {}) {
            const username = String(input.username || '').trim();
            if (!username) { return { error: '账号不能为空' }; }

            if (await this.findByUsername(username)) {
                return { error: `账号已存在: ${username}` };
            }

            const salt = passwordLib.makeSalt();

            try {
                const [insertId] = await db()(TABLE).insert({
                    username,
                    name: input.name || username,
                    role: ROLE_LIST.includes(input.role) ? input.role : '普通用户',
                    status: STATUS_LIST.includes(input.status) ? input.status : '启用',
                    salt,
                    password_hash: passwordLib.hash(input.password || '123456', salt)
                });

                return { row: this.toDTO(await this.find(insertId)) };
            } catch (error) {
                // username 上有唯一索引，并发下可能撞车
                if (error && error.code === 'ER_DUP_ENTRY') {
                    return { error: `账号已存在: ${username}` };
                }
                throw error;
            }
        }

        async update(id, input = {}) {
            const exists = await this.find(id);
            if (!exists) { return { error: `人员不存在: ${id}` }; }

            const patch = {};
            if (input.name !== undefined) { patch.name = input.name; }
            if (input.role !== undefined && ROLE_LIST.includes(input.role)) { patch.role = input.role; }
            if (input.status !== undefined && STATUS_LIST.includes(input.status)) { patch.status = input.status; }

            if (Object.keys(patch).length) {
                await db()(TABLE).where('id', Number(id)).update(patch);
            }

            return { row: this.toDTO(await this.find(id)) };
        }

        async remove(id) {
            const affected = await db()(TABLE).where('id', Number(id)).del();
            return affected > 0;
        }

        async resetPassword(id, password) {
            const exists = await this.find(id);
            if (!exists) { return false; }

            const salt = passwordLib.makeSalt();
            await db()(TABLE).where('id', Number(id)).update({
                salt,
                password_hash: passwordLib.hash(password || '123456', salt)
            });

            return true;
        }

        /** 记录最近登录时间 */
        async touchLogin(id) {
            await db()(TABLE).where('id', Number(id)).update({ last_login_at: db().fn.now() });
        }
    };
};
