import type { AgentDefinition } from '@Lycra-98/galaxy/dist/ai/agent/agent.interface';

/**
 * project-assistant —— 第一个真实 Agent 声明。
 *
 * 这里**只有声明**：用哪个技能、哪把工具、哪份提示词、哪个模型。
 * 没有任何执行逻辑（不写 execute、不写 if-else、不调模型）——
 * 谁来跑、怎么跑、跑几轮，是 runtime 的事（T5 起）。
 *
 * skills / tools 都是**名字引用**，必须与两个注册表里的 name 对得上：
 *   skills: project-query    → 业务 app/skills/project-query.skill.ts
 *   tools:  service-invoke   → 框架内置 builtin/service-invoke.tool.ts
 *   tools:  list_directory   → MCP filesystem server 暴露（source: 'mcp'）
 *   tools:  retrieve         → 框架内置 RAG 检索（source: 'builtin'）
 *
 * 关于 list_directory：
 *   它不是框架内置工具，而是启动时从 ai.mcp 里那个 filesystem server
 *   （tools/list）拉回来、再由 McpRegistryService 登记进同一个 ToolRegistry 的。
 *   所以这里只写名字 —— 编排层不区分内置还是 MCP，一律走注册表。
 *   若本机拉不起那个 server（例如首次 npx 下载失败），这个名字会找不到，
 *   Orchestrator 会 warn 并跳过这一条声明，其它能力照常可用。
 *
 * 关于 retrieve：
 *   名字与文案来自 ai.rag.tool（默认名就是 'retrieve'），由 ToolModule 在启动时
 *   随 RetrieverService 一起注册。topK 不在它的入参里 —— 取几条由 ai.rag.topK 决定，
 *   不下放给模型。
 *
 * 不写 model：留空即跟随 ai.llm.default，换模型只改配置，不碰声明。
 *
 * promptFile 指向**编译产物**（dist/…prompt.js），相对业务根：
 *   扫描器在运行期 require 它取字符串导出。写 app/prompts/…prompt.ts 不行 ——
 *   运行期没有 .ts，扫到的是源码文本，会把 `export const … = \`…\`` 读进提示词。
 */
const projectAssistant: AgentDefinition = {
  name: 'project-assistant',
  skills: ['project-query'],
  tools: ['service-invoke', 'list_directory', 'retrieve'],
  promptFile: 'dist/prompts/project-assistant.prompt.js',
};

export default projectAssistant;
