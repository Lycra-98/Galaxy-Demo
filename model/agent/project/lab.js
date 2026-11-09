/**
 * 项目覆盖层 —— 文件名 lab.js 就是 projKey = 'lab'
 *
 * 框架侧对应：elpis/model/index.js 的 projectExtendModel()
 * 合并规则（与 dashboard/demo.js 一致）：
 *   model 有 + project 有 → 递归覆盖
 *   model 有 + project 无 → 继承
 *   model 无 + project 有 → 追加
 *
 * 本项目的三个菜单都是 `moduleType: 'custom'`：
 *   前端 dashboard.vue 的 pathMap 里 custom → customConfig.path，
 *   点击时跳 `/view/dashboard${customConfig.path}`，
 *   所以 path 要写成 '/agent' / '/trace' / '/eval'（**不带** /view/dashboard 前缀，框架会加）。
 *
 * homePage 同理：header-view.vue 是
 *   window.location.replace(`/view/dashboard${projectItem.homePage}`)
 * 拼出来的，所以这里也不能带 /view/dashboard。
 */
module.exports = {
    name: 'Agent 实验室',
    desc: '项目助手对话 + 运行回放（Part3 智能体演示）',
    icon: '',

    // 默认落在「项目助手」这一项（key 与 menu[0].key 对齐）
    homePage: '/agent?proj_key=lab&key=project-assistant-chat',

    menu: [
        {
            key: 'project-assistant-chat',
            name: '项目助手',
            menuType: 'module',
            moduleType: 'custom',
            customConfig: {
                // → /view/dashboard/agent
                path: '/agent'
            },
            /**
             * 供页面读取：agent.vue 会用这份配置去决定挂哪个 Agent、打哪个 API 前缀，
             * 页面上再也不用把 agentName / apiBase 写死在模板里。
             */
            agentConfig: {
                agentName: 'project-assistant',
                apiBase: '/api/ai',
                /**
                 * 开线程记忆：agent-chat 把 threadId 存 sessionStorage，
                 * 追问时带上同一个 id，服务端就按这条线程拼历史。
                 * 关掉则每次都是新线程（无上下文），与旧行为一致。
                 */
                threadEnabled: true
            }
        },

        {
            key: 'agent-trace',
            name: 'Agent Trace',
            menuType: 'module',
            moduleType: 'custom',
            customConfig: {
                // → /view/dashboard/trace
                path: '/trace'
            }
        },

        {
            key: 'agent-eval',
            name: 'Agent 回归',
            menuType: 'module',
            moduleType: 'custom',
            customConfig: {
                // → /view/dashboard/eval（页面只读报告，跑批在终端 npm run eval）
                path: '/eval'
            }
            /**
             * 入口地址：/view/dashboard/eval?proj_key=lab&key=agent-eval
             *
             * 为什么这里没有 homePage 字段：homePage 是**项目级**配置
             * （header-view.vue 读 projectItem.homePage 做默认落地页），
             * 菜单项没有这个字段；菜单点击走的是 customConfig.path。
             * 所以 project 的 homePage 仍指向「项目助手」，这里只把 path 挂上。
             */
        }
    ]
};
