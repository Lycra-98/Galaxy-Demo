<template>
	<div class="agent-preview">
		<header class="agent-preview__head">
			<h2 class="agent-preview__title">Agent 对话预览</h2>
			<p class="agent-preview__desc">
				临时预览页：只挂载 agent-chat，用来肉眼验收「步骤时间线 + 流式正文」。
				不做运行记录与菜单逻辑；下节会改成正式的 Agent 页面。
			</p>
		</header>

		<agent-chat agent-name="project-assistant" api-base="/api/ai" />
	</div>
</template>

<script setup>
import AgentChat from '../../../widgets/agent-chat/agent-chat.vue';
</script>

<style scoped>
/*
 * 深色字 + 浅底，保证在 dashboard 的浅色背景上可读。
 * 不引用全局 dark 主题变量，避免标题被继承成白字。
 */
.agent-preview {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
	color: #1f2937;
}

.agent-preview__head {
	padding: 12px 14px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #ffffff;
}

.agent-preview__title {
	margin: 0 0 6px;
	color: #111827;
	font-size: 16px;
	font-weight: 600;
}

.agent-preview__desc {
	margin: 0;
	color: #374151;
	font-size: 13px;
	line-height: 1.6;
}
</style>
