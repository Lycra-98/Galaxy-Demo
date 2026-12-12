/**
 * 业务仓启动入口 —— 这就是「三行启动」。
 *
 * 框架侧对应：
 *   elpis/index.js:34   serverStart(options) → elpis-core.start(options)
 *   elpis-core/index.js 里按顺序执行 7 个 loader，再挂中间件、注册路由、listen
 *
 * ⚠️ process.cwd() 必须是本业务仓根目录：框架所有扫描都以 cwd 为基准
 *     - cwd/model/**          页面元数据
 *     - cwd/app/controller/** 业务控制器
 *     - cwd/app/router/**     业务路由
 *     - cwd/app/pages/**      业务页面入口（可选，本例不提供，直接用框架的 dashboard）
 *     - cwd/app/public/dist/**  构建产物与 .tpl
 */
process.env._ENV = process.env._ENV || 'local';

const { serverStart } = require('@Lycra-98/galaxy');

serverStart({
    // 框架仓和业务仓都叫 elpis 会混淆，这里用业务名
    name: 'elpis-demo 商品中心',

    // 路由兜底与「模板缺失」时的 302 目标
    // 注意：/view/dashboard 本身没有对应的前端路由，要带 /schema 才能看到页面
    homePage: '/view/dashboard/schema?key=product&proj_key=demo'
});
