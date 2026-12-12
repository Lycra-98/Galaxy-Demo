<template>
	<div class="trace-page">
		<header class="trace-page__head">
			<h2 class="trace-page__title">运行回放（Trace）</h2>
			<p class="trace-page__desc">
				输入 runId 查一次运行的完整记录；从「项目助手」页点「去 Trace 回放」会自动带过来。
			</p>
		</header>

		<form class="trace-form" @submit.prevent="query">
			<input
				v-model="runIdInput"
				class="trace-form__input"
				type="text"
				placeholder="run_xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
				:disabled="loading"
			/>
			<button type="submit" class="btn btn--primary" :disabled="loading">
				{{ loading ? '查询中…' : '查询' }}
			</button>
		</form>

		<div v-if="loading" class="hint">查询中…</div>

		<div v-else-if="error" class="hint hint--error">{{ error }}</div>

		<section v-else-if="record" class="record">
			<div class="record__head">
				<span class="record__agent">{{ record.agent }}</span>
				<span class="record__status" :class="`is-${record.status}`">{{ record.status }}</span>
				<span class="record__meta">runId：{{ record.runId }}</span>
				<span class="record__meta">开始：{{ formatTime(record.startedAt) }}</span>
				<span class="record__meta">总耗时：{{ totalDuration }}</span>
				<span class="record__meta">步骤：{{ record.steps?.length || 0 }}</span>
			</div>

			<div class="record__io">
				<div class="record__line">
					<span class="record__label">输入</span>
					<code class="record__code">{{ record.input }}</code>
				</div>
				<div class="record__line">
					<span class="record__label">输出</span>
					<code class="record__code">{{ record.output || '（无）' }}</code>
				</div>
				<div v-if="record.error" class="record__line">
					<span class="record__label">错误</span>
					<code class="record__code record__code--error">{{ record.error }}</code>
				</div>
			</div>

			<ol class="steps">
				<li v-for="step in record.steps" :key="step.index" class="steps__item">
					<div class="steps__row">
						<span class="steps__index">#{{ step.index }}</span>
						<span class="steps__type" :class="`is-${step.type}`">{{ step.type }}</span>
						<span class="steps__name">{{ step.name || '—' }}</span>
						<span v-if="step.source" class="steps__source">{{ step.source }}</span>
						<span v-if="step.action" class="steps__action">动作 {{ step.action }}</span>
						<span class="steps__offset">{{ offsetOf(step) }}</span>
					</div>

					<div v-if="step.detail" class="steps__detail">{{ step.detail }}</div>

					<details v-if="step.input !== undefined" class="steps__more">
						<summary>input</summary>
						<pre>{{ pretty(step.input) }}</pre>
					</details>

					<details v-if="step.output !== undefined" class="steps__more">
						<summary>output</summary>
						<pre>{{ pretty(step.output) }}</pre>
					</details>
				</li>
			</ol>
		</section>

		<div v-else class="hint">
			还没有查询结果。贴一个 runId 进来，或直接在「项目助手」里跑一轮后点「去 Trace 回放」。
		</div>
	</div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
// 与 agent-chat 共用同一份签名实现（SIGN_KEY 只有一处），避免复制第三份密钥
import { createSignHeaders } from '../../widgets/agent-chat/sse-stream.js';

const props = defineProps({
	apiBase: {
		type: String,
		default: '/api/ai'
	}
});

const route = useRoute();

const runIdInput = ref('');
const record = ref(null);
const loading = ref(false);
const error = ref('');

const pretty = (value) => {
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
};

const formatTime = (value) => {
	if (typeof value !== 'string') {
		return '—';
	}

	const parsed = new Date(value);

	return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('zh-CN', { hour12: false });
};

const totalDuration = computed(() => {
	const { startedAt, endedAt } = record.value || {};

	if (!startedAt || !endedAt) {
		return '—';
	}

	const span = new Date(endedAt).getTime() - new Date(startedAt).getTime();

	return Number.isFinite(span) ? `${span} ms` : '—';
});

/**
 * 每一步相对「运行开始」的时间偏移。
 *
 * 用偏移而不是「本步耗时」：step 只有 at 一个时间点，
 * 相邻两步相减会把等待时间算到后一步头上，容易误读。
 */
const offsetOf = (step) => {
	const startedAt = record.value?.startedAt;

	if (!startedAt || typeof step.at !== 'string') {
		return '';
	}

	const span = new Date(step.at).getTime() - new Date(startedAt).getTime();

	return Number.isFinite(span) ? `+${span} ms` : '';
};

const query = async () => {
	const runId = runIdInput.value.trim();

	if (runId === '') {
		error.value = '请先填入 runId';
		record.value = null;
		return;
	}

	loading.value = true;
	error.value = '';
	record.value = null;

	try {
		const response = await fetch(
			`${props.apiBase}/trace/${encodeURIComponent(runId)}`,
			{
				method: 'GET',
				// 同源请求，带登录 cookie；与其它接口同一套动态签名
				credentials: 'include',
				headers: createSignHeaders()
			}
		);

		const payload = await response.json();

		if (payload?.success === true) {
			record.value = payload.data;
		} else if (payload?.code === 40401) {
			error.value = `没有找到这条运行记录：${runId}`;
		} else {
			error.value = payload?.message || `查询失败（HTTP ${response.status}）`;
		}
	} catch (err) {
		error.value = err?.message || String(err);
	} finally {
		loading.value = false;
	}
};

onMounted(() => {
	// 从「去 Trace 回放」跳过来时 URL 上带着 runId，进页即查
	const fromQuery = route.query.runId;

	if (typeof fromQuery === 'string' && fromQuery.trim() !== '') {
		runIdInput.value = fromQuery.trim();
		query();
	}
});
</script>

<style scoped>
/* 浅底深字，不继承 dashboard 的 dark 主题变量 */
.trace-page {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
	color: #1f2937;
}

.trace-page__head {
	padding: 12px 14px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #ffffff;
}

.trace-page__title {
	margin: 0 0 6px;
	color: #111827;
	font-size: 16px;
	font-weight: 600;
}

.trace-page__desc {
	margin: 0;
	color: #374151;
	font-size: 13px;
	line-height: 1.6;
}

.trace-form {
	display: flex;
	gap: 8px;
}

.trace-form__input {
	flex: 1 1 auto;
	padding: 8px 12px;
	border: 1px solid #d1d5db;
	border-radius: 8px;
	background: #ffffff;
	color: #111827;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	font-size: 13px;
}

.trace-form__input::placeholder {
	color: #9ca3af;
}

.trace-form__input:focus {
	outline: 2px solid #93c5fd;
	outline-offset: 1px;
}

.btn {
	padding: 8px 16px;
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

.btn--primary:disabled {
	border-color: #cbd5e1;
	background: #e5e7eb;
	/* 禁用态也要能看清：用 #4b5563（6.5:1），不是更浅的灰 */
	color: #4b5563;
	cursor: not-allowed;
}

.hint {
	padding: 12px 14px;
	border: 1px dashed #cbd5e1;
	border-radius: 10px;
	background: #ffffff;
	color: #374151;
	font-size: 13px;
}

.hint--error {
	border-style: solid;
	border-color: #fecaca;
	background: #fef2f2;
	color: #991b1b;
}

.record {
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: 12px 14px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #ffffff;
}

.record__head {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 10px;
	padding-bottom: 8px;
	border-bottom: 1px solid #eef2f7;
}

.record__agent {
	color: #111827;
	font-size: 15px;
	font-weight: 600;
}

.record__status {
	padding: 0 8px;
	border: 1px solid #d1d5db;
	border-radius: 999px;
	background: #f3f4f6;
	color: #1f2937;
	font-size: 12px;
	font-weight: 600;
}

.record__status.is-done {
	border-color: #bbf7d0;
	background: #dcfce7;
	color: #14532d;
}

.record__status.is-failed {
	border-color: #fecaca;
	background: #fef2f2;
	color: #991b1b;
}

.record__status.is-max-iterations {
	border-color: #fde68a;
	background: #fef3c7;
	color: #78350f;
}

.record__meta {
	color: #4b5563;
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.record__io {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.record__line {
	display: flex;
	gap: 8px;
	align-items: baseline;
}

.record__label {
	flex: 0 0 32px;
	color: #374151;
	font-size: 12px;
	font-weight: 600;
}

.record__code {
	flex: 1 1 auto;
	color: #1f2937;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	font-size: 12px;
	white-space: pre-wrap;
	word-break: break-word;
}

.record__code--error {
	color: #991b1b;
}

.steps {
	margin: 0;
	padding: 0;
	list-style: none;
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.steps__item {
	padding: 8px 10px;
	border: 1px solid #eef2f7;
	border-radius: 8px;
	background: #f9fafb;
}

.steps__row {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 8px;
}

.steps__index {
	color: #6b7280;
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.steps__type {
	padding: 0 6px;
	border: 1px solid #d1d5db;
	border-radius: 4px;
	background: #ffffff;
	color: #1f2937;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	font-size: 12px;
	font-weight: 600;
}

.steps__type.is-plan {
	border-color: #bfdbfe;
	background: #dbeafe;
	color: #1e3a8a;
}
.steps__type.is-skill {
	border-color: #bbf7d0;
	background: #dcfce7;
	color: #14532d;
}
.steps__type.is-tool {
	border-color: #fde68a;
	background: #fef3c7;
	color: #78350f;
}
.steps__type.is-observe {
	border-color: #e9d5ff;
	background: #f3e8ff;
	color: #4c1d95;
}
.steps__type.is-final {
	border-color: #c7d2fe;
	background: #e0e7ff;
	color: #312e81;
}

.steps__name {
	color: #111827;
	font-size: 13px;
	font-weight: 600;
}

.steps__source {
	padding: 0 6px;
	border: 1px solid #cbd5e1;
	border-radius: 999px;
	background: #f1f5f9;
	color: #334155;
	font-size: 11px;
}

.steps__action {
	color: #4b5563;
	font-size: 12px;
}

.steps__offset {
	margin-left: auto;
	color: #4b5563;
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.steps__detail {
	margin-top: 4px;
	color: #374151;
	font-size: 12px;
	word-break: break-word;
}

.steps__more {
	margin-top: 4px;
	color: #374151;
	font-size: 12px;
}

.steps__more summary {
	cursor: pointer;
	color: #374151;
	font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.steps__more pre {
	margin: 6px 0 0;
	padding: 8px;
	max-height: 240px;
	overflow: auto;
	border: 1px solid #e5e7eb;
	border-radius: 6px;
	background: #ffffff;
	color: #111827;
	font-size: 12px;
	white-space: pre-wrap;
	word-break: break-word;
}
</style>
