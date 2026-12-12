import type {
  LlmChatOptions,
  LlmMessage,
  LlmProvider,
} from '@Lycra-98/galaxy/dist/ai/contracts';

/**
 * mock provider —— 断网 / 评测复现用的固定回答。
 *
 * 用途：
 *   · 没网、没有可用密钥时仍能验证「编排 / 流式 / Trace / Eval」整条链路；
 *   · 评测用例要求输出稳定可断言，真模型每次措辞不同，不适合做基线。
 *
 * 因此它**不发任何 HTTP**，也不需要 apiKey / baseURL。
 * 配置里通过 use: 引用（例如 ai.llm.models.mock.use = MockProvider）。
 */
export class MockProvider implements LlmProvider {
  readonly name = 'mock';

  async chat(
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<string> {
    const last = messages[messages.length - 1];
    const prompt = last?.content ?? '';

    // 固定前缀 + 原样回显，保证「能看出是 mock，也看得出请求确实到了」
    return `[mock] 固定回答（不联网）：收到「${prompt}」`;
  }
}
