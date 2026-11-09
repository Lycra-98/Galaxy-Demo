/**
 * 回归跑批脚本 —— 纯 node，不进框架。
 *
 * 用法：
 *   npm run dev              # 起服务（顺带 sync 框架 + build:modules；首次必须）
 *   npm run eval             # 另开一个终端跑批
 *
 * 为什么必须先 npm run dev：本脚本 require('elpis') 取断言库，
 * 而 node_modules/elpis 是框架的**拷贝**（file: 依赖 + install-links），
 * 只有 dev 里的 sync 会把它更新到最新产物；单跑 eval 可能还在旧拷贝上。
 *
 * 它做的事：
 *   1. 读本仓 config/config.default.js 的 ai.eval（用例 glob / 报告路径 / 服务端地址）；
 *   2. 先灌一次库（rag-fixture 需要有索引），再登录；
 *   3. **走真实 HTTP** 打 /api/ai/agent/run —— 不 import Orchestrator。
 *      只有走端点，鉴权、验签、DTO 校验才会一起被测到；
 *   4. 用**框架给的**断言库判定（require('elpis').assertions），把报告写到
 *      reportPath —— eval 页读的是同一份文件；
 *   5. 有 fail 就 exit(1)，给 CI 留口子。
 *
 * 为什么要自己拼签名：
 *   服务端对 /api/* 同时要 AuthTokenGuard（登录态）与 ApiSignGuard（s_t/s_sign）。
 *   签名密钥的唯一定义在框架前端 curl.js 里，这里按同一公式重算
 *   （md5(signKey_s_t)）；密钥是框架级常量，不从业务配置读。
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// ── 与 elpis/app/pages/common/curl.js 保持同一份密钥与公式 ────────────────
const SIGN_KEY = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212';
const REQUEST_TIMEOUT_MS = 180000;

function signHeaders() {
	const st = Date.now();

	return {
		s_t: String(st),
		s_sign: crypto.createHash('md5').update(`${SIGN_KEY}_${st}`).digest('hex')
	};
}

// ── 配置 ──────────────────────────────────────────────────────────────────
function loadEvalConfig() {
	let config;

	try {
		config = require('../config/config.default.js');
	} catch (error) {
		throw new Error(
			`读 config/config.default.js 失败：${error.message}\n` +
				'（该文件在 require 阶段会加载 dist/ 下的业务实现，先跑 npm run build:modules）'
		);
	}

	const evalConfig = config?.ai?.eval;

	if (!evalConfig || typeof evalConfig !== 'object') {
		throw new Error('config/config.default.js 缺少 ai.eval 配置');
	}

	return {
		casesGlob: evalConfig.casesGlob || 'dist/eval/*.cases.js',
		reportPath: evalConfig.reportPath || './data/eval/report.json',
		apiBase: String(evalConfig.apiBase || 'http://localhost:8080/api/ai').replace(/\/+$/, '')
	};
}

// ── 用例收集 ──────────────────────────────────────────────────────────────
/**
 * 只支持「目录 + 文件名通配」这一种形态（config 里就是 dist/eval/*.cases.js）。
 *
 * 为什么不用 glob 依赖：
 *   跑批脚本要在干净检出里也能跑；为一个单层通配再拉一个包不值得。
 *   真需要 ** 时再换实现，这里保持可读。
 */
function resolveCaseFiles(pattern, rootDir) {
	const normalized = pattern.split(path.sep).join('/');
	const slash = normalized.lastIndexOf('/');
	const dirPart = slash >= 0 ? normalized.slice(0, slash) : '.';
	const filePart = slash >= 0 ? normalized.slice(slash + 1) : normalized;
	const dir = path.resolve(rootDir, dirPart);

	if (!fs.existsSync(dir)) {
		return [];
	}

	const matcher = new RegExp(
		`^${filePart
			.split('*')
			.map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
			.join('.*')}$`
	);

	return fs
		.readdirSync(dir)
		.filter((file) => matcher.test(file))
		.sort()
		.map((file) => path.join(dir, file));
}

function loadCases(casesGlob, rootDir) {
	const files = resolveCaseFiles(casesGlob, rootDir);

	if (files.length === 0) {
		throw new Error(`没有找到用例：${casesGlob}（先 npm run build:modules）`);
	}

	const suites = files.map((file) => {
		const mod = require(file);
		const suite = mod?.default ?? mod;

		if (!suite || !Array.isArray(suite.cases) || suite.cases.length === 0) {
			throw new Error(`用例文件格式不对（需要 { name, cases[] }）：${file}`);
		}

		return { file, name: suite.name || path.basename(file), cases: suite.cases };
	});

	return {
		suite: suites.map((item) => item.name).join(','),
		cases: suites.flatMap((item) => item.cases)
	};
}

// ── 断言 ──────────────────────────────────────────────────────────────────
/**
 * 断言库由框架提供（elpis/index.js 的 assertions getter → dist/ai/eval/assertions）。
 *
 * 不在这里维护第二套判定标准：pass/fail 的口径只有框架一处，
 * 评测结论才和 Trace 里的 step 语义一致。
 */
function loadAssertions() {
	// 施工单写的是 @fsiaonma/elpis，本地 file: 依赖的实际包名是 elpis，两个都试一次
	const moduleIds = ['elpis'];

	for (const id of moduleIds) {
		let mod;

		try {
			mod = require(id);
		} catch (error) {
			if (error?.code === 'MODULE_NOT_FOUND' && String(error.message).includes(id)) {
				continue;
			}

			throw error;
		}

		const library = mod?.assertions;

		if (library && typeof library.runAssertions === 'function') {
			return { runAssertions: library.runAssertions, from: id };
		}
	}

	throw new Error(
		'框架没有导出 assertions.runAssertions（需要 elpis 已 build，且版本含 T11 评测断言）'
	);
}

/**
 * 空数组 = 「这条不断」。
 *
 * 框架的 stepsContain([]) 返回 false（它把空清单当「没命中」），
 * 而用例里 `stepsContain: []` 是在表达「不要求步骤」。
 * 调用前把空数组摘掉，别让它把用例判成失败。
 */
function normalizeSpec(assertion) {
	const spec = {};

	for (const [key, value] of Object.entries(assertion ?? {})) {
		if (Array.isArray(value) && value.length === 0) {
			continue;
		}

		spec[key] = value;
	}

	return spec;
}

function evaluate(result, assertion, library) {
	return library.runAssertions(result, normalizeSpec(assertion));
}

// ── HTTP ──────────────────────────────────────────────────────────────────
function createClient(apiBase) {
	const origin = new URL(apiBase).origin;
	let token = '';

	const request = async (method, url, body) => {
		const headers = {
			...signHeaders(),
			...(body === undefined ? {} : { 'Content-Type': 'application/json' })
		};

		if (token) {
			headers.Authorization = `Bearer ${token}`;
		}

		let response;

		try {
			response = await fetch(url, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
			});
		} catch (error) {
			throw new Error(`${method} ${url} 请求失败：${error.message}（服务起了吗？）`);
		}

		const text = await response.text();
		let payload;

		try {
			payload = JSON.parse(text);
		} catch {
			throw new Error(`${method} ${url} 返回的不是 JSON（HTTP ${response.status}）：${text.slice(0, 200)}`);
		}

		return payload;
	};

	return {
		origin,
		get token() {
			return token;
		},
		set token(value) {
			token = value;
		},
		request
	};
}

async function login(client, username, password) {
	const payload = await client.request('POST', `${client.origin}/api/auth/login`, {
		username,
		password
	});

	if (payload?.success !== true) {
		throw new Error(`登录失败：${payload?.message ?? '未知原因'}（code ${payload?.code ?? '-'}）`);
	}

	const nextToken = payload?.data?.token;

	if (typeof nextToken !== 'string' || nextToken === '') {
		throw new Error('登录成功但响应里没有 data.token');
	}

	client.token = nextToken;

	return payload?.data?.user ?? null;
}

// ── 跑批 ──────────────────────────────────────────────────────────────────
async function runCase(client, apiBase, testCase, library) {
	const turns =
		Array.isArray(testCase.turns) && testCase.turns.length > 0
			? testCase.turns
			: [{ input: testCase.input, assert: testCase.assert }];

	let threadId = '';
	let lastResult = null;

	for (const turn of turns) {
		const body = { agent: testCase.agent, input: turn.input };

		// 同一个 threadId 连跑：第二轮能看到第一轮的历史
		if (threadId) {
			body.threadId = threadId;
		}

		const payload = await client.request('POST', `${apiBase}/agent/run`, body);

		if (payload?.success !== true) {
			throw new Error(
				`/agent/run 失败：${payload?.message ?? '未知原因'}（code ${payload?.code ?? '-'}）`
			);
		}

		lastResult = payload.data;
		threadId = typeof lastResult?.threadId === 'string' ? lastResult.threadId : threadId;
	}

	const assertion = turns[turns.length - 1].assert ?? testCase.assert ?? {};
	const verdict = evaluate(lastResult, assertion, library);

	return {
		pass: verdict.pass === true,
		reason: verdict.reason ?? '',
		runId: lastResult?.runId ?? '',
		threadId: lastResult?.threadId ?? ''
	};
}

function writeReport(reportPath, report, rootDir) {
	const target = path.resolve(rootDir, reportPath);

	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

	return target;
}

async function main() {
	const rootDir = path.resolve(__dirname, '..');
	const evalConfig = loadEvalConfig();
	const { suite, cases } = loadCases(evalConfig.casesGlob, rootDir);

	console.log(`[eval] suite=${suite} cases=${cases.length} api=${evalConfig.apiBase}`);

	const client = createClient(evalConfig.apiBase);
	const user = await login(
		client,
		process.env.EVAL_USERNAME || 'admin',
		process.env.EVAL_PASSWORD || 'admin123'
	);

	console.log(`[eval] 登录成功：${user?.username ?? '(unknown)'}`);

	// 先灌库：rag-fixture 依赖索引存在（重复入库只会覆盖，幂等）
	// 端点由宿主自己开（/api/eval/ingest，框架不再提供 /api/ai/rag/ingest）；
	// 灌哪个目录由宿主配置决定，这里不传 path。
	const serverOrigin = new URL(evalConfig.apiBase).origin;

	try {
		const ingested = await client.request('POST', `${serverOrigin}/api/eval/ingest`);

		if (ingested?.success === true) {
			console.log(
				`[eval] 灌库完成：${ingested.data?.ingested ?? 0} 个文档 / ${ingested.data?.chunks ?? 0} 个片段`
			);
		} else {
			console.warn(`[eval] 灌库失败：${ingested?.message ?? '未知原因'}（rag-fixture 可能因此失败）`);
		}
	} catch (error) {
		console.warn(`[eval] 灌库失败：${error.message}（rag-fixture 可能因此失败）`);
	}

	const library = loadAssertions();

	console.log(`[eval] 断言库：${library.from}`);

	const results = [];
	let passCount = 0;

	for (const testCase of cases) {
		const startedAt = Date.now();

		try {
			const outcome = await runCase(client, evalConfig.apiBase, testCase, library);
			const entry = {
				id: testCase.id,
				pass: outcome.pass,
				reason: outcome.reason,
				runId: outcome.runId,
				threadId: outcome.threadId,
				durationMs: Date.now() - startedAt
			};

			results.push(entry);
			passCount += entry.pass ? 1 : 0;

			console.log(
				`${entry.pass ? '✅' : '❌'} ${entry.id}${entry.pass ? '' : ` — ${entry.reason}`} (${entry.durationMs}ms)`
			);
		} catch (error) {
			results.push({
				id: testCase.id,
				pass: false,
				reason: error.message,
				durationMs: Date.now() - startedAt
			});

			console.log(`❌ ${testCase.id} — ${error.message}`);
		}
	}

	const failCount = results.length - passCount;
	const report = {
		suite,
		ranAt: new Date().toISOString(),
		results,
		passCount,
		failCount
	};

	const target = writeReport(evalConfig.reportPath, report, rootDir);

	console.log(`\n[eval] ${passCount} passed / ${failCount} failed · ${results.length} total`);
	console.log(`[eval] 报告：${target}`);

	if (failCount > 0) {
		process.exitCode = 1;
	}
}

main().catch((error) => {
	console.error(`[eval] 跑批中止：${error.message}`);
	process.exitCode = 1;
});
