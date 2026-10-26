/**
 * 数据库初始化（幂等，可重复执行）
 *
 *   npm run db:init            # 建库建表 + 空表时灌初始数据
 *   npm run db:init -- --reset # 先 DROP 再重建（会清空数据）
 *
 * 为什么这里直接用 mysql2 而不走框架的 app.database：
 *   这是「部署前的准备脚本」，不能依赖 Koa 应用已经启动。
 *   框架的 app.database（knex）留给 service 层用。
 *
 * 连接参数统一取自 config/config.default.js 的 db 段，
 * 不在这里重复写一份，避免两边不一致。
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const passwordLib = require('../app/lib/password');

const dbConfig = require('../config/config.default').db;
const { host, port, user, password, database, charset } = dbConfig.connection;

const RESET = process.argv.includes('--reset');

const SEED_USERS = [
    { username: 'admin', name: '超级管理员', role: '管理员', status: '启用', salt: 'seed-admin-0001', password: 'admin123' },
    { username: 'zhangsan', name: '张三', role: '普通用户', status: '启用', salt: 'seed-zhangsan-02', password: 'user123' },
    { username: 'lisi', name: '李四', role: '普通用户', status: '启用', salt: 'seed-lisi-0003', password: 'user123' },
    { username: 'wangwu', name: '王五', role: '普通用户', status: '停用', salt: 'seed-wangwu-04', password: 'user123' }
];

const PRODUCT_NAMES = ['机械键盘', '无线鼠标', '显示器', '降噪耳机', '摄像头', '显示器支架'];

async function main() {
    console.log(`[db:init] 目标 ${user}@${host}:${port}  库=${database}`);

    // ① 建库 + 建表（schema.sql 自带 IF NOT EXISTS，重复跑安全）
    const conn = await mysql.createConnection({
        host, port, user, password,
        charset: charset || 'utf8mb4',
        multipleStatements: true
    });

    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

    if (RESET) {
        console.log('[db:init] --reset：先删除旧表');
        await conn.query('DROP TABLE IF EXISTS `demo_product`');
        await conn.query('DROP TABLE IF EXISTS `demo_user`');
    }

    await conn.query(schemaSql);
    console.log('[db:init] 建库建表完成');

    await conn.changeUser({ database });

    // ② 灌初始数据（只在表为空时灌，避免覆盖你手工改过的数据）
    const [[userCount]] = await conn.query('SELECT COUNT(*) AS c FROM `demo_user`');
    if (Number(userCount.c) === 0) {
        const rows = SEED_USERS.map(u => [
            u.username, u.name, u.role, u.status, u.salt,
            passwordLib.hash(u.password, u.salt)
        ]);
        await conn.query(
            'INSERT INTO `demo_user` (`username`,`name`,`role`,`status`,`salt`,`password_hash`) VALUES ?',
            [rows]
        );
        console.log(`[db:init] demo_user 灌入 ${rows.length} 条`);
    } else {
        console.log(`[db:init] demo_user 已有 ${userCount.c} 条，跳过灌入`);
    }

    const [[productCount]] = await conn.query('SELECT COUNT(*) AS c FROM `demo_product`');
    if (Number(productCount.c) === 0) {
        const rows = Array.from({ length: 24 }, (_, i) => {
            const n = i + 1;
            const price = (49 + ((i * 37) % 900) + (i % 100) / 100).toFixed(2);
            return [`${PRODUCT_NAMES[i % PRODUCT_NAMES.length]}-${String(n).padStart(3, '0')}`, price, i % 5 === 0 ? '下架' : '在售'];
        });
        await conn.query(
            'INSERT INTO `demo_product` (`name`,`price`,`status`) VALUES ?',
            [rows]
        );
        console.log(`[db:init] demo_product 灌入 ${rows.length} 条`);
    } else {
        console.log(`[db:init] demo_product 已有 ${productCount.c} 条，跳过灌入`);
    }

    // ③ 结果
    const [tables] = await conn.query('SHOW TABLES');
    console.log('[db:init] 当前表:', tables.map(t => Object.values(t)[0]).join(', '));

    const [accounts] = await conn.query('SELECT username, name, role, status FROM `demo_user` ORDER BY id');
    console.log('[db:init] 账号:');
    accounts.forEach(a => console.log(`           ${a.username.padEnd(10)} ${a.name.padEnd(8)} ${a.role.padEnd(6)} ${a.status}`));
    console.log('[db:init] 完成。密码：admin=admin123，其他=user123');

    await conn.end();
}

main().catch((error) => {
    console.error('[db:init] 失败:', error.message);
    process.exit(1);
});
