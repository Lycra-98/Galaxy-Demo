/**
 * 业务侧 dashboard 路由扩展。
 *
 * 框架的 entry.dashboard.js 会 import 这个文件（别名 $businessDashboardRouterConfig，
 * 业务没提供时用 blank.js 兜底），并这样调用：
 *
 *   if (typeof businessDashboardRouterConfig === 'function') {
 *       businessDashboardRouterConfig({ routes, siderRoutes });
 *   }
 *
 * 所以这里必须 **export default 一个函数**，从参数里拿 routes 往里 push，
 * 而不是自己 export 一个数组。
 *
 * ⚠️ 必须是 ESM 写法：Vite dev 走原生 ESM，`module.exports` 会直接报错。
 */
export default function businessDashboardRouterConfig({ routes }) {
	routes.push({
		path: '/view/dashboard/agent-preview',
		component: () => import('./complex-view/agent-preview/agent-preview.vue')
	});

	// 项目助手：正式对话页（widgets/agent-chat 的宿主）
	routes.push({
		path: '/view/dashboard/agent',
		component: () => import('./agent/agent.vue')
	});

	// 运行回放：按 runId 查一次运行的完整记录
	routes.push({
		path: '/view/dashboard/trace',
		component: () => import('./trace/trace.vue')
	});

	// Agent 回归：只读展示 scripts/eval.js 写下的最近一次报告
	routes.push({
		path: '/view/dashboard/eval',
		component: () => import('./eval/eval.vue')
	});
}
