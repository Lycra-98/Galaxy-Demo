/**
 * 前端构建入口
 *
 *   elpis/index.js:22   frontendBuild(env) → 按 env 分岔到 app/webpack/dev.js 或 prod.js
 *   app/webpack/dev.js  启动 webpack dev server（9002），只把 .tpl 落盘
 *   app/webpack/prod.js 执行一次生产构建，产物落 app/public/dist/prod
 *
 * 业务仓不需要写任何 webpack 配置：
 *   - 入口由框架两棵树扫描（框架 app/pages + 业务 app/pages）
 *   - alias（$elpis* 与 5 个业务扩展位）由框架提供
 */
const env = process.argv.includes('--prod') ? 'production' : 'local';

console.log(`[build] frontendBuild('${env}')`);
require('@Lycra-98/galaxy').frontendBuild(env);

if (env === 'local') {
    console.log('[build] dev server 起来后，页面入口仍然走 Koa：http://127.0.0.1:8080/view/dashboard');
}
