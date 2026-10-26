/**
 * 业务配置 —— 会被框架的 config loader 合并。
 *
 * 框架侧对应：elpis-core/loader/config.js
 *   ① 先读框架自己的 config/config.default.js
 *   ② 再合并业务仓的 config/config.default.js（本文件，浅合并覆盖）
 *   ③ 最后按 _ENV 合并 config.local.js / config.beta.js / config.prod.js
 *   结果挂到 app.config，业务里用 app.config.xxx 取
 */
module.exports = {
    name: 'elpis-demo',
    desc: '用本地 elpis(part1) 框架跑起来的最小业务仓',

    // 自定义业务配置项，演示 config 合并生效
    brand: {
        title: '商品中心',
        version: '1.0.0'
    },

    // 登录态配置（被 app/service/auth.js 读取）
    jwt: {
        // ⚠️ 生产必须换成环境变量注入，不要写死在仓库里
        secret: 'elpis-demo-jwt-secret-change-me-in-production',
        expiresIn: '2h'
    }
};
