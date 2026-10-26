/**
 * 人员 / 用户数据（纯内存，演示用）
 *
 * 框架侧对应：elpis-core/loader/service.js 扫 cwd/app/service/**\/*.js
 * 挂在 app.service.user，由 loader 实例化一次，所以内存数据跨请求保持
 *
 * 密码不存明文：scrypt(password, salt) 派生 32 字节
 * 注意：演示用的 seed 密码是写死在这儿的，真实项目请接数据库并换掉
 */
const crypto = require('crypto');
const { Service } = require('elpis');

// 下拉选项，前端 model 里也会用到同样的值
const ROLE_LIST = ['管理员', '普通用户'];
const STATUS_LIST = ['启用', '停用'];

function hashPassword(password, salt) {
    return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

const SEED = [
    { id: 1, username: 'admin', name: '超级管理员', role: '管理员', status: '启用', salt: 'seed-admin-0001', password: 'admin123', createdAt: '2024-01-01 09:00:00' },
    { id: 2, username: 'zhangsan', name: '张三', role: '普通用户', status: '启用', salt: 'seed-zhangsan-02', password: 'user123', createdAt: '2024-02-11 10:20:00' },
    { id: 3, username: 'lisi', name: '李四', role: '普通用户', status: '启用', salt: 'seed-lisi-0003', password: 'user123', createdAt: '2024-03-05 14:35:00' },
    { id: 4, username: 'wangwu', name: '王五', role: '普通用户', status: '停用', salt: 'seed-wangwu-04', password: 'user123', createdAt: '2024-04-18 16:02:00' }
];

module.exports = (app) => {
    // Service.Base 是工厂函数 (app) => class，必须调用一次拿到类
    const BaseService = Service.Base(app);

    return class UserService extends BaseService {
        constructor() {
            super();

            this.rows = SEED.map(({ password, ...rest }) => ({
                ...rest,
                passwordHash: hashPassword(password, rest.salt)
            }));
            this.nextId = SEED.length + 1;

            // 列表接口不能吐出密码相关字段
            this.toDTO = this.toDTO.bind(this);
        }

        /** 去掉 passwordHash / salt，返回可直接给前端的对象 */
        toDTO(row) {
            if (!row) { return null; }
            const { passwordHash, salt, ...dto } = row;
            return dto;
        }

        list({ keyword, role, status, page, size } = {}) {
            let result = this.rows;

            if (keyword) {
                const k = String(keyword).trim();
                result = result.filter(row =>
                    row.username.includes(k) || row.name.includes(k)
                );
            }
            if (role) { result = result.filter(row => row.role === role); }
            if (status) { result = result.filter(row => row.status === status); }

            const p = page && page > 0 ? Number(page) : 1;
            const s = size && size > 0 ? Number(size) : 50;
            const start = (p - 1) * s;

            return {
                total: result.length,
                list: result.slice(start, start + s).map(this.toDTO)
            };
        }

        find(id) {
            return this.rows.find(row => row.id === Number(id)) || null;
        }

        findByUsername(username) {
            return this.rows.find(row => row.username === String(username || '').trim()) || null;
        }

        /**
         * 校验账号密码
         * @returns 命中返回原始行（含 role/status），否则 null
         */
        verify(username, password) {
            const row = this.findByUsername(username);
            if (!row) { return null; }

            const input = hashPassword(password, row.salt);
            // 长度不等时 timingSafeEqual 会抛错，先比长度
            if (input.length !== row.passwordHash.length) { return null; }

            return crypto.timingSafeEqual(Buffer.from(input), Buffer.from(row.passwordHash)) ? row : null;
        }

        create(input = {}) {
            const username = String(input.username || '').trim();
            if (!username) { return { error: '账号不能为空' }; }
            if (this.findByUsername(username)) { return { error: `账号已存在: ${username}` }; }

            const salt = crypto.randomBytes(8).toString('hex');
            const row = {
                id: this.nextId++,
                username,
                name: input.name || username,
                role: ROLE_LIST.includes(input.role) ? input.role : '普通用户',
                status: STATUS_LIST.includes(input.status) ? input.status : '启用',
                salt,
                passwordHash: hashPassword(input.password || '123456', salt),
                createdAt: new Date().toISOString().slice(0, 19).replace('T', ' ')
            };

            this.rows.unshift(row);
            return { row: this.toDTO(row) };
        }

        update(id, input = {}) {
            const row = this.find(id);
            if (!row) { return { error: `人员不存在: ${id}` }; }

            if (input.name !== undefined) { row.name = input.name; }
            if (input.role !== undefined && ROLE_LIST.includes(input.role)) { row.role = input.role; }
            if (input.status !== undefined && STATUS_LIST.includes(input.status)) { row.status = input.status; }

            return { row: this.toDTO(row) };
        }

        remove(id) {
            const index = this.rows.findIndex(row => row.id === Number(id));
            if (index < 0) { return false; }
            this.rows.splice(index, 1);
            return true;
        }

        resetPassword(id, password) {
            const row = this.find(id);
            if (!row) { return false; }

            const salt = crypto.randomBytes(8).toString('hex');
            row.salt = salt;
            row.passwordHash = hashPassword(password || '123456', salt);
            return true;
        }

        /** 记录一下最近登录时间，纯演示 */
        touchLogin(id) {
            const row = this.find(id);
            if (!row) { return; }
            row.lastLoginAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
        }
    };
};
