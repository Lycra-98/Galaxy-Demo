import type {
  LlmChatOptions,
  LlmMessage,
  LlmProvider,
} from '@Lycra-98/galaxy/dist/ai/contracts';

/**
 * 原生协议 provider —— **对照标本，本节不调用**。
 *
 * 存在的意义：把「不走兼容协议、直接对接某家原生 API」时需要的形状写出来，
 * 让人能对照「框架内置的兼容协议适配」与「业务自写原生实现」差在哪。
 *
 * 本节刻意不实现请求：
 *   · 不写 fetch，避免引入任何网络依赖；
 *   · 不写密钥读取，避免配置里出现多余字段；
 *   · 真要用时，把它接到 config 的 use: 上，再把 chat() 填完即可。
 */
export class DashscopeNativeProvider implements LlmProvider {
  readonly name = 'dashscope-native';

  constructor(
    private readonly options: {
      /** 原生接口的地址（由使用方注入，不在本文件写死）。 */
      endpoint: string;
      /** 原生接口要求的模型名。 */
      model: string;
      /** 密钥由使用方注入。 */
      apiKey: string;
    },
  ) {}

  async chat(
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<string> {
    // 对照标本：本节不调用，因此不做任何请求
    throw new Error(
      'DashscopeNativeProvider 是对照标本，本节不实现调用；需要时接 use: 并补完 chat()',
    );
  }
}
