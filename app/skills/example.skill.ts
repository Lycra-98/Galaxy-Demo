import type {
  SkillContext,
  SkillDefinition,
} from '@Lycra-98/galaxy/dist/ai/skill/skill.interface';

/**
 * 技能空壳示例 —— 只用来说明文件约定，**不含任何业务逻辑**。
 *
 * T3 起替换为真实技能（届时扫描器会把它登记进注册表）。
 */
const exampleSkill: SkillDefinition = {
  name: 'example',
  description: '空壳示例：说明 *.skill.ts 的默认导出形状',

  // 入参 schema 由技能自己声明，运行时据此校验与提示模型
  inputSchema: {
    type: 'object',
    properties: {},
    additionalProperties: true,
  },

  // 参数必须显式标注类型（demo 开启了 noImplicitAny，隐式 any 会编译失败）
  async execute(input: unknown, ctx: SkillContext): Promise<unknown> {
    return { input, runId: ctx.runId ?? null };
  },
};

export default exampleSkill;
