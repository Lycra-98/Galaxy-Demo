# app/prompts · 提示词

放 **`*.prompt.ts`**。一个文件一组提示词，**导出字符串**（可具名导出 + 默认导出）。

## 约定

```ts
export const xSystemPrompt = '你是……';

export default xSystemPrompt;
```

- 只放**字符串常量**，不要在这里拼逻辑、读配置或发请求。
- 需要按场景拼装的部分，由调用方（Agent 声明或框架 runtime）完成。
- 名字建议 `*SystemPrompt` / `*UserPrompt` 区分用途。

## 为什么单独一个目录

提示词是最常改、最需要 review 的部分。独立成 `*.prompt.ts` 后：

- 改动集中在可 diff 的纯文本里，不和执行代码混在一起；
- Agent 声明可以按名引用，不用把长提示词塞进 `AgentDefinition`；
- 扫描器按同一套约定装载，未来做提示词版本管理时不用挪位置。

## 编译

`npm run build:modules` 编译到 `dist/prompts/*.prompt.js`。
