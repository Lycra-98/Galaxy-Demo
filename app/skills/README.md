# app/skills · 技能

放 **`*.skill.ts`**。一个文件一个技能，**默认导出** `SkillDefinition`。

## 约定

```ts
import type { SkillContext, SkillDefinition } from '@Lycra-98/galaxy/dist/ai/skill/skill.interface';

const xSkill: SkillDefinition = {
  name: 'x',                  // 注册用的唯一名
  description: '一句话说明',   // 给模型看的描述
  inputSchema: { type: 'object', properties: {} },
  async execute(input: unknown, ctx: SkillContext): Promise<unknown> {
    // input 由 inputSchema 约束；ctx 由运行时传入（runId / threadId 等）
    return null;
  },
};

export default xSkill;
```

- **必须显式标注参数类型**：`input: unknown`、`ctx: SkillContext`（demo 开着 `noImplicitAny`，隐式 any 直接编译失败）。
- 类型从框架的编译产物引（`@Lycra-98/galaxy/dist/...`），不要在本仓复制一份接口。
- 技能里只写「一次能力调用」，**不要**在这里做编排或多步流程 —— 那是框架 runtime 的事。

## 编译

`npm run build:modules` 会把 `app/skills/*.skill.ts` 编译到 `dist/skills/*.skill.js`，
框架按扫描约定装载（与 `app/modules/**` 同一套心智）。
