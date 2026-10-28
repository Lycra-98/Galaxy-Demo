/**
 * 业务配置 —— 会被框架的 config loader 合并。
 *
 * 框架侧对应：elpis-core/loader/config.js
 *   ① 先读框架自己的 config/config.default.js
 *   ② 再合并业务仓的 config/config.default.js（本文件，浅合并覆盖）
 *   ③ 最后按 _ENV 合并 config.local.js / config.beta.js / config.prod.js
 *   结果挂到 app.config，业务里用 app.config.xxx 取
 */
// 登录态密钥唯一来源：Guard 与 AuthService 都读 config.jwtSecreKey，
// jwt.secret 是 1.0 时期的写法，仍指向同一个值（等 Koa 版 service 删除后可以只留 jwtSecreKey）
const JWT_SECRET = process.env.JWT_SECRET || 'elpis-demo-jwt-secret-change-me-in-production';

module.exports = {
    name: 'elpis-demo',
    desc: '用本地 elpis(part1) 框架跑起来的最小业务仓',

    // 自定义业务配置项，演示 config 合并生效
    brand: {
        title: '商品中心',
        version: '1.0.0'
    },

    // 登录态配置
    //
    // jwtSecreKey —— Nest 侧统一读这个键（AuthTokenGuard 与 AuthService 共用同一份，
    //   不允许各自写死）。下面的 jwt.secret 是 1.0 时期的写法，指向同一个值，
    //   等 Koa 版 app/service/auth.js 删除后可以只保留 jwtSecreKey。
    jwtSecreKey: JWT_SECRET,

    jwt: {
        // ⚠️ 生产必须换成环境变量注入，不要写死在仓库里
        secret: JWT_SECRET,
        expiresIn: '2h'
    },

    /**
     * 数据库配置
     *
     * 框架侧对应：elpis/app/extend/database.js
     *   const { db } = app.config;
     *   return require('knex')(db);   → 挂到 app.database
     *
     * 注意 client 必须是 'mysql2'：
     *   MySQL 8.0.34 起弃用、9.0 起移除 mysql_native_password，
     *   老的 mysql@2 驱动连不上，框架已把依赖从 mysql 换成 mysql2。
     */
    db: {
        client: 'mysql2',
        connection: {
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || 'admin',
            database: process.env.DB_NAME || 'elpis_demo',
            charset: 'utf8mb4',
            timezone: 'local'
        },
        pool: {
            min: 0,
            max: 10,
            // 空闲连接 30 秒回收，避免本地开发把 MySQL 连接占满
            idleTimeoutMillis: 30000
        }
    }
};
