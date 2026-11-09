/**
 * Agent 实验室 —— 模型骨架。
 *
 * 目录名就是 modelKey：`model/agent/` → modelKey = 'agent'（由 elpis/model/index.js 注入）。
 *
 * 与 dashboard 领域的关系：
 *   两者都是 `mode: 'dashboard'`，也就是同一个前端入口（entry.dashboard.js）渲染，
 *   区别只在**项目**：切到 proj_key=lab 时，菜单换成 agent 领域这一套。
 *   所以这里只放骨架，具体菜单写在 project/lab.js（project 覆盖 model）。
 *
 * 为什么 menu 先留空：
 *   领域骨架描述"这一类项目共同的部分"，本项目特有的菜单放在 project 里。
 *   覆盖规则是「同 key 递归合并、缺的继承、多的追加」，骨架留空不会丢东西。
 */
module.exports = {
    // 模板类型：沿用 dashboard 的入口与布局（自定义菜单靠 moduleType: 'custom' 分派）
    mode: 'dashboard',

    name: 'Agent 实验室',
    desc: 'Part3 智能体：项目助手对话与运行回放',

    icon: '',

    // 兜底首页；具体项目会覆盖成自己的菜单
    homePage: '/agent?proj_key=lab&key=project-assistant-chat',

    menu: []
};
