# app/agents · Agent 声明

放 **`*.agent.ts`**。一个文件一个 Agent，**默认导出** `AgentDefinition`。

## 约定

```ts
import type { AgentDefinition } from '@Lycra-98/galaxy/dist/ai/agent/agent.interface';

const xAgent: AgentDefinition = {
  name: 'x',
  skills: ['skill-a', 'skill-b'],   // 用哪些技能（按注册名引用）
  tools: ['tool-a'],                // 用哪些工具（按注册名引用）
  prompt: '系统提示词或提示词标识',
  model: 'default',                 // 可选，不写则用配置里的默认模型
};

export default xAgent;
```

- Agent 是**纯声明**：只说「用哪些技能/工具、用什么提示词、用哪个模型」。
- **不要**在这里写 `runAgent()`、循环、分支或任何执行逻辑 —— 执行在框架 runtime 里完成，
  这样换 Agent 不需要改代码，只改声明。
- 引用的 `skills` / `tools` 名字必须与对应注册表里的名字一致。

## 编译

`npm run build:modules` 编译到 `dist/agents/*.agent.js`，框架按扫描约定装载。
