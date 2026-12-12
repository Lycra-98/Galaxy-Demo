<template>
	<article class="tool-call-card">
		<header class="tool-call-card__head">
			<span class="tool-call-card__type" :class="`is-${type}`">{{ typeLabel }}</span>
			<span class="tool-call-card__name">{{ step.name || '(未声明名字)' }}</span>
			<span v-if="step.source" class="tool-call-card__source" :class="`is-${step.source}`">
				{{ step.source }}
			</span>
			<span v-if="time" class="tool-call-card__time">{{ time }}</span>
		</header>

		<div class="tool-call-card__row">
			<span class="tool-call-card__label">入参</span>
			<code class="tool-call-card__code">{{ inputSummary }}</code>
		</div>

		<div class="tool-call-card__row">
			<span class="tool-call-card__label">结果</span>
			<code class="tool-call-card__code" :class="{ 'is-error': isError }">
				{{ outputSummary }}
			</code>
		</div>

		<details v-if="hasPayload" class="tool-call-card__more">
			<summary>完整数据</summary>
			<pre class="tool-call-card__pre">{{ payload }}</pre>
		</details>
	</article>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
	/** 单条 step 对象（来自 SSE 的 step 事件，或 done 里补齐的那份） */
	step: {
		type: Object,
		default: () => ({})
	}
});

/**
 * 只处理 skill / tool 两类。
 *
 * 为什么不做成通用「任意 step 卡片」：
 *   plan / observe / final 要的是**一行摘要**（能一眼看到循环在转），
 *   塞进卡片反而把时间线撑长。分工由父组件决定，这里不猜。
 */
const type = computed(() => props.step.type || 'tool');

const typeLabel = computed(() => (type.value === 'skill' ? '技能调用' : '工具调用'));

const isError = computed(
	() => props.step.output === undefined && Boolean(props.step.detail)
);

/** 摘要：压到一行，太长就截断，避免一条记录把时间线撑爆。 */
const summarize = (value, limit = 140) => {
	if (value === undefined || value === null || value === '') {
		return '（无）';
	}

	let text;

	if (typeof value === 'string') {
		text = value;
	} else {
		try {
			text = JSON.stringify(value);
		} catch {
			text = String(value);
		}
	}

	return text.length > limit ? `${text.slice(0, limit)}…` : text;
};

const inputSummary = computed(() => summarize(props.step.input));

const outputSummary = computed(() => {
	if (props.step.output !== undefined) {
		return summarize(props.step.output);
	}

	return props.step.detail ? `失败：${props.step.detail}` : '（执行中…）';
});

const hasPayload = computed(
	() => props.step.input !== undefined || props.step.output !== undefined
);

const payload = computed(() => {
	const dump = { input: props.step.input, output: props.step.output };

	try {
		return JSON.stringify(dump, null, 2);
	} catch {
		return String(dump);
	}
});

/** step.at 是 ISO 串；只取时分秒，够定位又不占宽。 */
const time = computed(() => {
	if (typeof props.step.at !== 'string') {
		return '';
	}

	const parsed = new Date(props.step.at);

	return Number.isNaN(parsed.getTime())
		? ''
		: parsed.toLocaleTimeString('zh-CN', { hour12: false });
});
</script>

<style scoped>
/*
 * 浅底深字。颜色全部写死 + scoped：
 * 不继承 dashboard 的 dark 主题变量，避免白字落到浅底上看不见。
 */
.tool-call-card {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 10px 12px;
	border: 1px solid #e5e7eb;
	border-left-width: 3px;
	border-left-color: #94a3b8;
	border-radius: 8px;
	background: #ffffff;
	color: #1f2937;
	font-size: 13px;
	line-height: 1.5;
}

.tool-call-card__head {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 8px;
}

.tool-call-card__type {
	padding: 0 6px;
	border: 1px solid #d1d5db;
	border-radius: 4px;
	background: #f3f4f6;
	color: #1f2937;
	font-size: 12px;
	font-weight: 600;
}

.tool-call-card__type.is-skill {
	border-color: #bbf7d0;
	background: #dcfce7;
	color: #14532d;
}

.tool-call-card__type.is-tool {
	border-color: #fde68a;
	background: #fef3c7;
	color: #78350f;
}

.tool-call-card__name {
	color: #111827;
	font-weight: 600;
	word-break: break-all;
}

.tool-call-card__source {
	padding: 0 6px;
	border: 1px solid #cbd5e1;
	border-radius: 999px;
	background: #f1f5f9;
	color: #334155;
	font-size: 11px;
}

.tool-call-card__source.is-builtin {
	border-color: #bfdbfe;
	background: #dbeafe;
	color: #1e3a8a;
}

.tool-call-card__source.is-mcp {
	border-color: #e9d5ff;
	background: #f3e8ff;
	color: #4c1d95;
}

.tool-call-card__time {
	margin-left: auto;
	color: #4b5563;
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.tool-call-card__row {
	display: flex;
	gap: 8px;
	align-items: baseline;
}

.tool-call-card__label {
	flex: 0 0 32px;
	color: #374151;
	font-size: 12px;
	font-weight: 600;
}

.tool-call-card__code {
	flex: 1 1 auto;
	color: #1f2937;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	font-size: 12px;
	white-space: pre-wrap;
	word-break: break-word;
}

.tool-call-card__code.is-error {
	color: #991b1b;
}

.tool-call-card__more {
	color: #374151;
	font-size: 12px;
}

.tool-call-card__more summary {
	cursor: pointer;
	color: #374151;
}

.tool-call-card__pre {
	margin: 6px 0 0;
	padding: 8px;
	max-height: 220px;
	overflow: auto;
	border: 1px solid #e5e7eb;
	border-radius: 6px;
	background: #f9fafb;
	color: #111827;
	font-size: 12px;
	white-space: pre-wrap;
	word-break: break-word;
}
</style>
