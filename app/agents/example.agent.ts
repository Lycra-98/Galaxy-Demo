import type { AgentDefinition } from '@Lycra-98/galaxy/dist/ai/agent/agent.interface';

/**
 * Agent 空壳示例 —— **纯声明**，不含任何执行逻辑。
 *
 * T4 起扫描器会收集它并在注册表里暴露；T5 起由 framework runtime 执行。
 */
const exampleAgent: AgentDefinition = {
  name: 'example',

  // 按注册名引用技能与工具（此处留空，T3/T4 有真实条目后再填）
  skills: [],
  tools: [],

  // 提示词：可以是内联字符串，也可以引用 app/prompts 下的导出
  prompt: 'You are a helpful assistant.',
};

export default exampleAgent;
