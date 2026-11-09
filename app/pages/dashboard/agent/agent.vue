<template>
	<div class="agent-page">
		<header class="agent-page__head">
			<h2 class="agent-page__title">项目助手</h2>
			<p class="agent-page__desc">
				可以查询项目配置的助手。它会自己决定调用技能或工具，过程实时显示在步骤时间线里。
			</p>
		</header>

		<agent-chat
			:agent-name="effectiveAgentName"
			:api-base="effectiveApiBase"
			:thread-enabled="effectiveThreadEnabled"
			@run-complete="onRunComplete"
		/>

		<section v-if="runId" class="run-bar">
			<div class="run-bar__row">
				<span class="run-bar__label">runId</span>
				<code class="run-bar__value">{{ runId }}</code>
			</div>

			<div class="run-bar__actions">
				<button type="button" class="btn btn--ghost" @click="copyRunId">
					{{ copied ? '已复制' : '复制 runId' }}
				</button>
				<button type="button" class="btn btn--primary" @click="goTrace">
					去 Trace 回放
				</button>
			</div>
		</section>
	</div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useMenuStore } from '$elpisStore/menu.js';
import AgentChat from '../../widgets/agent-chat/agent-chat.vue';

const props = defineProps({
	agentName: {
		type: String,
		default: 'project-assistant'
	},
	apiBase: {
		type: String,
		default: '/api/ai'
	},
	/** 是否开线程记忆；菜单里的 agentConfig.threadEnabled 优先 */
	threadEnabled: {
		type: Boolean,
		default: false
	}
});

const route = useRoute();
const router = useRouter();

/**
 * 菜单里的 agentConfig（model/agent/project/lab.js 提供）。
 *
 * 有就用菜单配置，没有就回退到 props：
 *   同一个页面既能被「项目助手」菜单挂载（agentName/apiBase 来自 model），
 *   也能被别的页面 import 时用 props 指定 —— 页面本身不写死是哪个 Agent。
 */
const menuStore = useMenuStore();

const menuItem = computed(() =>
	menuStore.findMenuItem({ key: 'key', value: route.query.key })
);

const effectiveAgentName = computed(
	() => menuItem.value?.agentConfig?.agentName || props.agentName
);

const effectiveApiBase = computed(
	() => menuItem.value?.agentConfig?.apiBase || props.apiBase
);

/**
 * 线程记忆开关。
 *
 * 菜单没写这一项时退到 props（默认 false）—— 与加入记忆之前的行为一致，
 * 不会因为「框架支持了」就默认给所有 agent 开上下文。
 */
const effectiveThreadEnabled = computed(
	() => menuItem.value?.agentConfig?.threadEnabled ?? props.threadEnabled
);

const runId = ref('');
const copied = ref(false);

/**
 * 当前项目 key。
 *
 * 与 dashboard.vue 同一个取法：先看 URL，再退到 boot 时挂在 window 上的值。
 * 少了它，跳到 Trace 页后顶部菜单认不出当前项目，会掉回默认项。
 */
const projKey = computed(() => route.query.proj_key || window.projKey || '');

const onRunComplete = ({ runId: id }) => {
	runId.value = id || '';
	copied.value = false;
};

const copyRunId = async () => {
	try {
		await navigator.clipboard.writeText(runId.value);
		copied.value = true;
	} catch {
		// 非安全上下文（http + 非 localhost）时没有 clipboard API，退到老办法
		copied.value = false;
	}
};

/**
 * 跳 Trace 回放页。
 *
 * query 一个都不能少：
 *   runId    要回放哪一次
 *   key      顶部菜单靠它高亮（header-view 读 route.query.key）；
 *            只带 runId 的话，页面切过去了但菜单仍停在「项目助手」
 *   proj_key 当前项目，切页后 dashboard 还要靠它取项目配置
 */
const goTrace = () => {
	const query = { runId: runId.value, key: 'agent-trace' };

	if (projKey.value) {
		query.proj_key = projKey.value;
	}

	router.push({ path: '/view/dashboard/trace', query });
};
</script>

<style scoped>
/* 浅底深字；不继承全局 dark 主题变量 */
.agent-page {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
	color: #1f2937;
}

.agent-page__head {
	padding: 12px 14px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #ffffff;
}

.agent-page__title {
	margin: 0 0 6px;
	color: #111827;
	font-size: 16px;
	font-weight: 600;
}

.agent-page__desc {
	margin: 0;
	color: #374151;
	font-size: 13px;
	line-height: 1.6;
}

.run-bar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	padding: 10px 14px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #ffffff;
}

.run-bar__row {
	display: flex;
	align-items: baseline;
	gap: 8px;
	min-width: 0;
}

.run-bar__label {
	flex: 0 0 auto;
	color: #374151;
	font-size: 12px;
	font-weight: 600;
}

.run-bar__value {
	color: #111827;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	font-size: 12px;
	word-break: break-all;
}

.run-bar__actions {
	display: flex;
	gap: 8px;
}

.btn {
	padding: 6px 14px;
	border-radius: 8px;
	font-size: 13px;
	font-weight: 600;
	cursor: pointer;
}

.btn--primary {
	border: 1px solid #1d4ed8;
	background: #2563eb;
	color: #ffffff;
}

.btn--ghost {
	border: 1px solid #d1d5db;
	background: #ffffff;
	color: #374151;
}
</style>
