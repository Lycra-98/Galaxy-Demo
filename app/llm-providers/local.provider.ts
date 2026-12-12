import type {
  LlmChatOptions,
  LlmMessage,
  LlmProvider,
} from '@Lycra-98/galaxy/dist/ai/contracts';

/**
 * local provider —— 「内网自部署模型」这一类扩展的示范。
 *
 * 现实里它可能连公司内网的自建服务；本节的目的是先把**扩展点**立起来，
 * 所以它不发任何 HTTP、不依赖本机跑着什么服务，只返回一句可辨认的固定文字。
 *
 * 与 mock 的区别：多提供一个按字切片的 streamChat()，用来演示「业务 provider
 * 想自己掌控分段时可以长什么样」。注意：当前框架的自定义通道走 chat() / chatRaw()
 * （见 elpis/app/ai/runtime/langchain/langchain-planner.service.ts:97 的 planWithCustom），
 * 不会调用 streamChat —— 流式端点由运行时按模型输出自行切片，所以这个方法目前是示例性的。
 */
export class LocalProvider implements LlmProvider {
  readonly name = 'local';

  private readonly reply = '[local] 内网自部署模型返回';

  async chat(
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<string> {
    return this.reply;
  }

  /** 按字切片逐段吐出，让流式端点有真正的多段输出。 */
  async *streamChat(
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): AsyncIterable<string> {
    for (const char of this.reply) {
      yield char;
    }
  }
}
