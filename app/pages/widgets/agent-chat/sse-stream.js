import md5 from 'md5';

/**
 * SSE 流式请求的辅助模块（只给 agent-chat.vue 用）。
 *
 * 为什么不用 $elpisCommon/curl.js：
 *   curl 基于 axios，axios 会**把响应体缓冲完**才 resolve，
 *   而这里要的是「一段一段到、一段一段渲染」。所以必须用 fetch + ReadableStream。
 *
 * ⚠️ 签名密钥与框架 app/pages/common/curl.js 里的 signKey 必须一致：
 *   那边把 signKey 写在函数内部、没有导出，而业务仓不允许改框架，
 *   所以这里只能复制同一个常量。两边同时改才不会 445。
 *   （密钥本来就随前端包下发，复制不构成新的泄露面。）
 */
const SIGN_KEY = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212';

/** 生成动态签名头：s_t（毫秒时间戳）+ s_sign（md5(signKey_st)）。 */
export function createSignHeaders(extra = {}) {
	const st = Date.now();

	return {
		...extra,
		s_t: String(st),
		s_sign: md5(`${SIGN_KEY}_${st}`)
	};
}

/**
 * 解析一条 SSE 事件块（形如 `data: {...}`，可能多行）。
 * 非 data 行（注释、心跳）忽略；解析不了的行也忽略，不让脏数据打断整条流。
 */
function dispatchBlock(block, onEvent) {
	const data = block
		.split(/\r?\n/)
		.filter(line => line.startsWith('data:'))
		.map(line => line.slice('data:'.length).trim()) // 从data:后开始截取完整的块可能有多行
		.join('\n');

	if (data === '' || data === '[DONE]') {
		return;
	}

	let payload;
	try {
		payload = JSON.parse(data);
	} catch {
		return;
	}

	onEvent(payload);
}

/** 从缓冲区里切出所有完整事件，返回剩下的残片。 */
function drainBuffer(buffer, onEvent) {
	let rest = buffer;

	for (;;) {
		const matched = rest.match(/\r?\n\r?\n/);
		if (!matched) {
			return rest;
		}

		dispatchBlock(rest.slice(0, matched.index), onEvent);
		rest = rest.slice(matched.index + matched[0].length);
	}
}

/**
 * 逐块读取响应体并派发事件。
 *
 * UTF-8 安全的关键：TextDecoder 必须在每次 decode 时带 `{ stream: true }`，
 * 否则一个中文字被切在两个 TCP 块之间时会解成乱码（U+FFFD）。
 * 流结束时再调一次 decode() 把尾部残字节吐出来。
 */
export async function readSseStream(body, onEvent) {
	const reader = body.getReader();
	const decoder = new TextDecoder('utf-8');
	let buffer = '';

	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) {
				break;
			}

			buffer += decoder.decode(value, { stream: true });
			buffer = drainBuffer(buffer, onEvent);
		}

		buffer += decoder.decode();

		// 服务端正常收尾时最后一个事件也带 \n\n，这里兜底处理没有结尾空行的实现
		if (buffer.trim() !== '') {
			drainBuffer(`${buffer}\n\n`, onEvent);
		}
	} finally {
		reader.releaseLock();
	}
}

/**
 * POST 一个 SSE 端点，边收边回调。
 *
 * 非流式响应（例如 40401 Agent 不存在、442 参数错、40100 未登录）在这里被识别出来：
 * 服务端在写响应头之前就返回 JSON，此时 content-type 不是 text/event-stream，
 * 直接抛错交给组件渲染，而不是当成"流断了"。
 */
export async function postSseStream({ url, body, onEvent, signal }) {
	const response = await fetch(url, {
		method: 'POST',
		// 同源请求，带登录 cookie（与 curl.js 的鉴权链路一致）
		credentials: 'include',
		headers: createSignHeaders({ 'Content-Type': 'application/json' }),
		body: JSON.stringify(body),
		signal
	});

	const contentType = response.headers.get('content-type') || '';

	if (!contentType.includes('text/event-stream')) {
		let payload = null;
		try {
			payload = await response.json();
		} catch {
			payload = null;
		}

		const error = new Error(
			payload?.message || `请求失败（HTTP ${response.status}）`
		);
		error.code = payload?.code;
		throw error;
	}

	if (!response.body) {
		throw new Error('响应没有可读的 body，无法解析 SSE');
	}

	await readSseStream(response.body, onEvent);
}
