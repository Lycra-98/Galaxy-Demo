<template>
	<section class="agent-chat">
		<header class="agent-chat__head">
			<div class="agent-chat__title">智能助手</div>
			<div class="agent-chat__agent">agent：{{ agentName }}</div>
		</header>

		<!--
			每次提问一条 turn，历史留着。
			之前是「单轮覆盖」：send() 里把 answer/steps 清空，
			所以跑完一次再问，上一次的问答就没了 —— 这里改成追加。
		-->
		<div v-for="turn in turns" :key="turn.id" class="turn">
			<div class="bubble bubble--user">
				<div class="bubble__label">用户</div>
				<div class="bubble__text">{{ turn.question }}</div>
			</div>

			<!--
				步骤时间线在正文**上方**。
				这是刻意的：step 事件比第一个字更早到（规划/执行阶段模型还没吐字），
				把它放在下面会让人在沉默期盯着一片空白。
			-->
			<ol v-if="turn.steps.length" class="timeline">
				<li v-for="step in turn.steps" :key="step.index" class="timeline__item">
					<span class="timeline__index">{{ step.index }}</span>

					<!--
						skill / tool：交给 tool-call-card（有入参、结果、完整数据可展开）。
						其余类型（plan / observe / final）留一行摘要 ——
						它们本来就没有"调用"这层，卡片只会把时间线撑长。
						注意：**不按类型过滤**，这里只是选渲染形态，五类都会出现。
					-->
					<template v-if="isCallStep(step)">
						<tool-call-card :step="step" class="timeline__card" />
					</template>

					<template v-else>
						<span class="timeline__type" :class="`is-${step.type}`">
							{{ typeLabel(step.type) }}
						</span>
						<span class="timeline__name">{{ step.name || oneLine(step) || '—' }}</span>
						<span v-if="step.detail" class="timeline__detail">{{ step.detail }}</span>
					</template>
				</li>
			</ol>
			<div v-else-if="turn.status === 'streaming'" class="timeline timeline--empty">
				<span class="dot"></span>正在规划…
			</div>

			<div v-if="turn.answer || turn.status === 'streaming'" class="bubble bubble--assistant">
				<div class="bubble__label">助手</div>
				<div class="bubble__text">
					{{ turn.answer }}<span v-if="turn.status === 'streaming'" class="caret">▍</span>
				</div>
			</div>

			<div v-if="turn.status === 'error'" class="status status--error">
				出错：{{ turn.error }}
			</div>
			<div v-else-if="turn.status === 'aborted'" class="status status--warn">
				{{ turn.error || '连接已中断' }}
			</div>

			<div v-if="turn.runId" class="run-id">runId：{{ turn.runId }}</div>
		</div>

		<form class="composer" @submit.prevent="send">
			<textarea
				v-model="input"
				class="composer__input"
				rows="2"
				placeholder="问点什么，例如：demo 项目有哪些菜单？"
				:disabled="streaming"
				@keydown.enter.exact.prevent="send"
			></textarea>

			<div class="composer__actions">
				<button
					v-if="streaming"
					type="button"
					class="btn btn--ghost"
					@click="stop"
				>
					停止
				</button>
				<button type="submit" class="btn btn--primary" :disabled="!canSend">
					发送
				</button>
			</div>
		</form>
	</section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import ToolCallCard from '../tool-call-card/tool-call-card.vue';
import { postSseStream } from './sse-stream.js';

const props = defineProps({
	/** 用哪个 Agent；默认就是业务里那个 project-assistant，不在组件内部写死 */
	agentName: {
		type: String,
		default: 'project-assistant'
	},
	/** API 前缀，便于换网关 / 换版本时改一处 */
	apiBase: {
		type: String,
		default: '/api/ai'
	},
	/**
	 * 是否开线程记忆（菜单 agentConfig.threadEnabled 传进来）。
	 * 关着就是旧行为：每次都是新线程，追问不带上下文。
	 */
	threadEnabled: {
		type: Boolean,
		default: false
	}
});

const emit = defineEmits(['run-complete']);

/**
 * 线程记忆：一个 agent 一条 threadId，存在 sessionStorage。
 *
 * 为什么是 sessionStorage 而不是 localStorage：
 *   线程是「这次浏览会话里聊到哪」的上下文。换标签页 / 重开浏览器应当从干净线程开始，
 *   否则用户会莫名接上一段很久以前的对话。
 *
 * 为什么 threadId 不由前端生成：
 *   服务端统一发 `thr_<uuid>` 并校验格式（ThreadService.resolve，非法值会被拼进
 *   文件路径前挡住），客户端只负责「拿到就存、下次带回」。
 *
 * 开关来自菜单 agentConfig.threadEnabled —— 关掉时下面的读写全部让位，
 * 组件行为与加记忆之前完全一致。
 */
const THREAD_STORAGE_PREFIX = 'elpis-agent-thread:';

const threadStorageKey = (name) => `${THREAD_STORAGE_PREFIX}${name}`;

/** 当前线程 id；空串表示「还没聊过 / 开关关着」，此时请求里不带这个字段。 */
const threadId = ref('');

/**
 * 从 storage 读回当前 agent 的 threadId。
 *
 * 为什么是 async：菜单配置（agentConfig.threadEnabled / agentName）可能比首条消息
 * 更晚就绪 —— 父页面要等 menuStore 拿到菜单。发送前 await 一次，确保那时读到的是
 * 当前 agent 的 key，而不是上一轮 props 的。
 */
const loadThreadId = async () => {
	threadId.value = '';

	if (!props.threadEnabled) {
		return threadId.value;
	}

	try {
		threadId.value =
			window.sessionStorage.getItem(threadStorageKey(props.agentName)) || '';
	} catch {
		// 隐私模式 / storage 被禁用：读不到就当新线程，不影响对话
		threadId.value = '';
	}

	return threadId.value;
};

/** done 帧带回的 threadId 落盘，下一句沿用同一条线程。 */
const saveThreadId = (id) => {
	if (!props.threadEnabled || typeof id !== 'string' || id.trim() === '') {
		return;
	}

	threadId.value = id.trim();

	try {
		window.sessionStorage.setItem(threadStorageKey(props.agentName), threadId.value);
	} catch {
		// 存不进去只影响「刷新后续聊」，本轮对话照常
	}
};

/** 发送前确保已按当前 agent 读过一次 —— 异步菜单就绪后的首条也要带上 id。 */
const ensureThreadIdLoaded = () => loadThreadId();

// 开关或 agent 变了就重新读：切换菜单 / 换 agent 时不能把上一条线程的 id 带过去
watch(
	[() => props.threadEnabled, () => props.agentName],
	loadThreadId,
	{ immediate: true }
);

/** 步骤类型 → 中文标签。**保留原文 type**，只做显示映射，绝不过滤。 */
const TYPE_LABELS = {
	plan: '计划',
	skill: '技能',
	tool: '工具',
	observe: '观察',
	final: '收尾'
};

const typeLabel = (type) => TYPE_LABELS[type] || type;

/** skill / tool 用卡片渲染，其余（plan / observe / final）用一行摘要。 */
const isCallStep = (step) => step.type === 'skill' || step.type === 'tool';

/** 一行摘要：plan 看动作与目标，observe 看结果，final 看结论开头。 */
const oneLine = (step) => {
	if (step.type === 'plan') {
		return [
			step.action ? `动作 ${step.action}` : '',
			step.name ? `目标 ${step.name}` : ''
		]
			.filter(Boolean)
			.join(' · ');
	}

	if (step.type === 'observe') {
		return step.name ? `${step.name} 结果已回填` : '结果已回填';
	}

	if (step.type === 'final') {
		const text = typeof step.output === 'string' ? step.output : '';
		return text ? text.replace(/\s+/g, ' ').slice(0, 80) : '';
	}

	return '';
};

const input = ref('');

/**
 * 会话历史：每问一次追加一条 turn，**不覆盖**上一条。
 *
 * turn = {
 *   id, question, answer, steps[], runId,
 *   status: 'streaming' | 'done' | 'error' | 'aborted',
 *   error
 * }
 *
 * 为什么不再用单个 answer/steps：
 *   单轮存储会在下一次 send 时被清空，表现为「上一次的问答消失」。
 *   这里只负责"看得见历史"，与后端记忆是两件事：
 *   后端只在 threadEnabled 时收 threadId，按同一条线程拼历史 ——
 *   刷新页面后 turns 会清空，但 threadId 还在 sessionStorage 里，
 *   追问依然接得上（见上面的 loadThreadId / saveThreadId）。
 */
const turns = ref([]);

const streaming = computed(() =>
	turns.value.some((turn) => turn.status === 'streaming')
);

let controller = null;
let seed = 0;

const canSend = computed(
	() => input.value.trim() !== '' && !streaming.value
);

/** 按 index 合并：同一 index 覆盖（例如 done 里带了更完整的 output），新 index 追加。 */
const mergeStep = (turn, step) => {
	if (!step || typeof step !== 'object') {
		return;
	}

	const at = turn.steps.findIndex((item) => item.index === step.index);

	if (at >= 0) {
		turn.steps.splice(at, 1, step);
	} else {
		turn.steps.push(step);
	}
};

const send = async () => {
	if (!canSend.value) {
		return;
	}

	const text = input.value.trim();

	// 先读一次线程 id：菜单配置可能是异步到的，不能直接信任挂载时的值
	await ensureThreadIdLoaded();

	seed += 1;

	/**
	 * ⚠️ 必须 reactive() 包一层再 push。
	 *
	 * 踩过的坑：直接 push 一个普通对象进 ref([])，然后在闭包里改这个原始对象
	 * （turn.answer += … / turn.steps.push(…)），**Vue 收不到通知** ——
	 * 数据其实变了，页面却一动不动，表现为「接口返回了、页面卡在正在规划…」。
	 * 因为 ref 只在数组这一层做代理，数组元素里的原始对象不在代理链上。
	 */
	const turn = reactive({
		id: `turn_${seed}`,
		question: text,
		answer: '',
		steps: [],
		runId: '',
		status: 'streaming',
		error: ''
	});

	turns.value.push(turn);
	input.value = '';

	controller = new AbortController();
	let sawDone = false;

	try {
		await postSseStream({
			url: `${props.apiBase}/agent/run/stream`,
			/**
			 * threadId 有则带（空串不带：服务端会新建一条并回到 done 帧里）。
			 * 不写成 threadId: '' —— 服务端把空串归一成新建，但字段能省就省，
			 * 抓包时一眼能看出这一轮是新线程还是续聊。
			 */
			body: {
				agent: props.agentName,
				input: text,
				...(threadId.value ? { threadId: threadId.value } : {})
			},
			signal: controller.signal,
			onEvent: (event) => {
				// 增量文本：UTF-8 已在 readSseStream 里按 stream 解码，这里直接拼字符串
				if (event.type === 'delta') {
					turn.answer += event.content ?? '';
					return;
				}

				// 步骤：**立刻**进时间线，类型原样保留（plan / skill / tool / observe / final）
				if (event.type === 'step') {
					mergeStep(turn, event.step);
					return;
				}

				// done：与非流式 /agent/run 的信封同构
				if (event.success === true && event.data) {
					sawDone = true;
					turn.runId = event.data.runId || '';
					// 服务端首次会新建 threadId，续聊则原样带回；存起来供下一句使用
					saveThreadId(event.data.threadId);
					turn.answer = event.data.output ?? turn.answer;

					// 补齐时间线：只追加/覆盖，**不整表替换**，避免把已经显示的 plan/observe/final 冲掉
					for (const step of event.data.steps || []) {
						mergeStep(turn, step);
					}

					turn.steps.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
					turn.status = 'done';

					emit('run-complete', {
						runId: turn.runId,
						steps: turn.steps
					});
					return;
				}

				// 服务端在流中途报错：{ success: false, message, code }
				if (event.success === false) {
					throw new Error(event.message || '运行失败');
				}
			}
		});

		// 流正常结束但没收到 done —— 属于断流，不能装作成功
		if (!sawDone) {
			turn.status = 'aborted';
			turn.error = '连接中断：没有收到 done 事件';
		}
	} catch (error) {
		if (error?.name === 'AbortError') {
			turn.status = 'aborted';
			turn.error = '已停止生成';
		} else {
			turn.status = 'error';
			turn.error = error?.message || String(error);
		}
	} finally {
		controller = null;
	}
};

/**
 * 清空会话（可选，由宿主页面调用）：历史与 threadId 一起清掉，下一句就是新线程。
 *
 * 只清 storage 里的 id 不够 —— 页面上还显示着旧问答，用户会以为还在聊同一条线程。
 * 所以 turns 也一起清；这是「新会话」而不是「清 id、接着显示旧记录」。
 */
const resetConversation = () => {
	turns.value = [];
	threadId.value = '';

	try {
		window.sessionStorage.removeItem(threadStorageKey(props.agentName));
	} catch {
		// 清不掉也无害：服务端仍按新 id 建线程，旧 id 只是留在 storage 里
	}
};

const stop = () => {
	controller?.abort();
};

defineExpose({ resetConversation });
</script>

<style scoped>
/*
 * 浅色 dashboard 配深色文字。
 * 全部颜色写死在这里、并加 scoped：
 * 不继承全局 dark 主题的 --el-text-color-*（那是白字，落到浅底上就看不见了）。
 */
.agent-chat {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	background: #f8fafc;
	color: #1f2937;
	font-size: 14px;
	line-height: 1.6;
}

.agent-chat__head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	padding-bottom: 8px;
	border-bottom: 1px solid #e5e7eb;
}

.agent-chat__title {
	font-size: 16px;
	font-weight: 600;
	color: #111827;
}

.agent-chat__agent {
	font-size: 12px;
	color: #4b5563;
}

/* ── 步骤时间线 ── */
.timeline {
	margin: 0;
	padding: 8px 10px;
	list-style: none;
	border: 1px dashed #cbd5e1;
	border-radius: 8px;
	background: #ffffff;
}

.timeline--empty {
	display: flex;
	align-items: center;
	gap: 8px;
	color: #4b5563;
	font-size: 13px;
}

.timeline__item {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 8px;
	padding: 4px 0;
}

.timeline__item + .timeline__item {
	border-top: 1px dashed #eef2f7;
}

.timeline__index {
	min-width: 20px;
	color: #6b7280;
	font-variant-numeric: tabular-nums;
}

.timeline__type {
	padding: 0 6px;
	border: 1px solid #d1d5db;
	border-radius: 4px;
	background: #f3f4f6;
	color: #1f2937;
	font-size: 12px;
	font-weight: 600;
}

/* 每种 step 一个可辨识的浅底 + 深字，色差足够但都不刺眼 */
.timeline__type.is-plan {
	border-color: #bfdbfe;
	background: #dbeafe;
	color: #1e3a8a;
}
.timeline__type.is-skill {
	border-color: #bbf7d0;
	background: #dcfce7;
	color: #14532d;
}
.timeline__type.is-tool {
	border-color: #fde68a;
	background: #fef3c7;
	color: #78350f;
}
.timeline__type.is-observe {
	border-color: #e9d5ff;
	background: #f3e8ff;
	color: #4c1d95;
}
.timeline__type.is-final {
	border-color: #c7d2fe;
	background: #e0e7ff;
	color: #312e81;
}

.timeline__card {
	flex: 1 1 100%;
}

.timeline__name {
	color: #111827;
	font-weight: 600;
}

.timeline__detail {
	flex: 1 1 100%;
	color: #374151;
	font-size: 13px;
}

/* ── 气泡 ── */
.messages {
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.bubble {
	padding: 10px 12px;
	border-radius: 10px;
}

.bubble__label {
	margin-bottom: 4px;
	font-size: 12px;
	font-weight: 600;
}

.bubble__text {
	color: #1f2937;
	white-space: pre-wrap;
	word-break: break-word;
}

.bubble--user {
	border: 1px solid #bfdbfe;
	background: #dbeafe;
}

.bubble--user .bubble__label {
	color: #1e40af;
}

.bubble--user .bubble__text {
	color: #1f2937;
}

.bubble--assistant {
	border: 1px solid #e5e7eb;
	background: #ffffff;
}

.bubble--assistant .bubble__label {
	color: #374151;
}

.caret {
	color: #6b7280;
}

/* ── 状态 ── */
.status {
	padding: 8px 10px;
	border-radius: 8px;
	font-size: 13px;
}

.status--error {
	border: 1px solid #fecaca;
	background: #fef2f2;
	color: #991b1b;
}

.status--warn {
	border: 1px solid #fde68a;
	background: #fffbeb;
	color: #92400e;
}

/* ── 输入区 ── */
.composer {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.composer__input {
	width: 100%;
	box-sizing: border-box;
	padding: 10px 12px;
	border: 1px solid #d1d5db;
	border-radius: 8px;
	background: #ffffff;
	color: #111827;
	font-family: inherit;
	font-size: 14px;
	line-height: 1.5;
	resize: vertical;
}

.composer__input::placeholder {
	color: #9ca3af;
}

.composer__input:focus {
	outline: 2px solid #93c5fd;
	outline-offset: 1px;
}

.composer__input:disabled {
	background: #f3f4f6;
	color: #4b5563;
}

.composer__actions {
	display: flex;
	justify-content: flex-end;
	gap: 8px;
}

.btn {
	padding: 6px 16px;
	border-radius: 8px;
	font-size: 14px;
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
	color: #6b7280;
	cursor: not-allowed;
}

.btn--ghost {
	border: 1px solid #d1d5db;
	background: #ffffff;
	color: #374151;
}

.run-id {
	color: #6b7280;
	font-size: 12px;
	word-break: break-all;
}

.dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: #2563eb;
	animation: pulse 1s ease-in-out infinite;
}

@keyframes pulse {
	0%,
	100% {
		opacity: 0.25;
	}
	50% {
		opacity: 1;
	}
}
</style>
