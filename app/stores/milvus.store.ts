import type {
  VectorHit,
  VectorRecord,
  VectorStore,
} from '@Lycra-98/galaxy/dist/ai/store/store.interface';
import type { VectorStoreOptions } from '@Lycra-98/galaxy/dist/ai/store/internal/load-store-config';

import { MilvusClient, DataType } from '@zilliz/milvus2-sdk-node';

/** 业务侧配置里 Milvus 特有的那份（其余键由框架透传进来）。 */
interface MilvusOptions extends VectorStoreOptions {
  address?: string;
  token?: string;
  collection?: string;
  /** 显式给 VarChar 主键的长度上限（片段 id 很短，512 足够）。 */
  maxLength?: number;
}

/**
 * Milvus 向量库实现 —— **业务侧实现**（放在 demo，SDK 不进框架）。
 *
 * 为什么写在这里而不是 elpis：
 *   向量库是外部基础设施，每个项目接的可能不同（Milvus / pgvector / Qdrant）。
 *   框架只留 `ai.store.vector.use` 这个钩子（与 ai.llm.models.*.use 同一纪律），
 *   实现与驱动依赖归业务仓 —— 框架包不会被各家 SDK 撑大。
 *
 * 配置（config.default.js 的 ai.store.vector）：
 *   use: require('../dist/stores/milvus.store').MilvusVectorStore
 *   driver: 'milvus'
 *   address: '127.0.0.1:19530'
 *   collection: 'elpis_docs'
 *   dim: 1024                 ← 必须与 ai.embedding 的模型维度一致
 *   metric: 'COSINE'          ← COSINE / L2 / IP
 *   token: '…'                ← 开了鉴权的实例才需要（走 config.local.js）
 *
 * 三个"以为通了其实错了"的高发区（都在这里处理）：
 *   ① score 方向：COSINE/IP 越大越相近，L2 是距离越小越好 →
 *      统一归一成 0~1「越大越相近」再交给上层。
 *   ② 维度不一致：库里维度与当前 embedding 模型不一致时必须抛可读错误，
 *      否则表现为"检索永远没结果"，比报错难查得多。
 *   ③ 首次使用要建集合 + 建索引 + load，缺一步 search 会报 collection not loaded。
 */
export class MilvusVectorStore implements VectorStore {
  private readonly client: MilvusClient;

  private readonly collection: string;

  private readonly dim: number;

  private readonly metric: string;

  private readonly maxLength: number;

  /** 是否已确认集合就绪（建过 + load 过）。 */
  private ready = false;

  /** 串行化"首次建集合"，避免并发 ingest 时重复建。 */
  private initializing: Promise<void> | null = null;

  constructor(options: MilvusOptions) {
    const address = options.address ?? '127.0.0.1:19530';

    this.client = new MilvusClient({
      address,
      ...(typeof options.token === 'string' && options.token !== ''
        ? { token: options.token }
        : {}),
    });

    this.collection = options.collection ?? 'elpis_docs';

    if (typeof options.dim !== 'number' || options.dim <= 0) {
      throw new Error(
        'MilvusVectorStore 需要 ai.store.vector.dim（向量维度），且必须与 ai.embedding 的模型一致',
      );
    }

    this.dim = options.dim;
    this.metric = (options.metric ?? 'COSINE').toUpperCase();
    this.maxLength = options.maxLength ?? 512;
  }

  async upsert(records: VectorRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    await this.ensureCollection();

    // 维度先校验：混着写会让整个集合的检索静默失效
    for (const record of records) {
      if (record.embedding.length !== this.dim) {
        throw new Error(
          `向量维度不一致：配置 dim=${this.dim}，实际 ${record.embedding.length}（${record.id}）。` +
            '请检查 ai.embedding 的模型是否被换过',
        );
      }
    }

    await this.client.upsert({
      collection_name: this.collection,
      data: records.map((record) => ({
        id: record.id,
        docId: record.docId,
        text: record.text,
        // 集合开了动态字段，meta 直接塞对象
        meta: record.meta ?? {},
        embedding: record.embedding,
      })),
    });

    // 落盘一次，保证紧接着的 search 能看见（否则要等 flush 周期）
    await this.client.flushSync({ collection_names: [this.collection] });
  }

  async query(embedding: number[], topK: number): Promise<VectorHit[]> {
    if (!Array.isArray(embedding) || embedding.length !== this.dim) {
      throw new Error(
        `查询向量维度不一致：配置 dim=${this.dim}，实际 ${
          Array.isArray(embedding) ? embedding.length : '非数组'
        }`,
      );
    }

    // 还没建过集合：返回空，别让第一次检索把入库流程也拖失败
    if (!(await this.hasCollection())) {
      return [];
    }

    await this.ensureCollection();

    const result = await this.client.search({
      collection_name: this.collection,
      data: [embedding],
      limit: Math.max(1, Math.floor(topK)),
      // id 必须显式列出来：Milvus 只在 output_fields 里要了主键时才回它，
      // 否则命中里只有 score + 业务字段，VectorHit.id 会变成空串
      output_fields: ['id', 'docId', 'text', 'meta'],
    });

    const hits = Array.isArray(result?.results) ? result.results : [];

    return hits.map((hit) => {
      const record = hit as unknown as Record<string, unknown>;

      return {
        id: String(record.id ?? ''),
        docId: String(record.docId ?? ''),
        text: String(record.text ?? ''),
        score: toSimilarity(Number(record.score ?? 0), this.metric),
        meta: (record.meta ?? undefined) as Record<string, unknown> | undefined,
      };
    });
  }

  // ── 内部 ──────────────────────────────────────────────────────────────

  private async hasCollection(): Promise<boolean> {
    try {
      const response = (await this.client.hasCollection({
        collection_name: this.collection,
      })) as unknown as { value?: boolean };

      return Boolean(response?.value);
    } catch {
      return false;
    }
  }

  /** 建集合 + load，只做一次（并发调用共享同一个 promise）。 */
  private async ensureCollection(): Promise<void> {
    if (this.ready) {
      return;
    }

    if (!this.initializing) {
      this.initializing = this.createIfNeeded().finally(() => {
        this.initializing = null;
      });
    }

    await this.initializing;
    this.ready = true;
  }

  private async createIfNeeded(): Promise<void> {
    if (!(await this.hasCollection())) {
      /**
       * 用**显式 schema** 建集合，不能用 SDK 的「简单形式」。
       *
       * 为什么：简单形式内部调 buildDefaultSchema()，它给 VarChar 主键
       * 只填 data_type 不填 max_length，而 SDK 自己的校验
       * （Validate.js）要求 VarChar 必须有 max_length →
       * 直接报 "The `max_length` property is missing"。
       * 而 CreateColReq 的类型里根本没有 max_length 字段，补不了。
       *
       * 所以走 fields 形式：
       *   id        VarChar 主键（我们的 id 是 `docId#index`，不是数字）
       *   docId     VarChar，回答里要引用它
       *   text      VarChar，片段正文（按字节算，给足 16KB）
       *   meta      JSON，业务附加信息
       *   embedding FloatVector
       * 索引单独 createIndex（fields 形式不接受 index_type）。
       */
      await this.client.createCollection({
        collection_name: this.collection,
        // Strong：写完立刻可查。默认 Bounded 下 upsert 后紧接着 search
        // 可能读到旧副本（本地单机场景下这个坑很容易被当成"覆盖没生效"）
        consistency_level: 'Strong',
        fields: [
          {
            name: 'id',
            data_type: DataType.VarChar,
            is_primary_key: true,
            max_length: this.maxLength
          },
          { name: 'docId', data_type: DataType.VarChar, max_length: 512 },
          { name: 'text', data_type: DataType.VarChar, max_length: 16384 },
          { name: 'meta', data_type: DataType.JSON },
          {
            name: 'embedding',
            data_type: DataType.FloatVector,
            dim: this.dim
          }
        ]
      });

      await this.client.createIndex({
        collection_name: this.collection,
        field_name: 'embedding',
        index_type: 'AUTOINDEX',
        metric_type: this.metric
      });
    }

    await this.client.loadCollection({ collection_name: this.collection });

    // 等 load 真正完成，否则紧接着的 insert/search 偶发失败
    await this.waitForLoaded();
  }

  /** 轮询 load 状态，最多等 ~10s。 */
  private async waitForLoaded(): Promise<void> {
    const startedAt = Date.now();

    for (;;) {
      const state = (await this.client.getLoadState({
        collection_name: this.collection
      })) as unknown as { state?: string | number };

      if (String(state?.state ?? '').toLowerCase().includes('loaded')) {
        return;
      }

      if (Date.now() - startedAt > 10_000) {
        // 超时不致命：search 会自己报 collection not loaded，错误更明确
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

/**
 * 把 Milvus 返回的 score 归一成「0~1，越大越相近」。
 *
 * COSINE / IP：本身越大越相近（COSINE 在 [-1,1]，夹到 [0,1]）
 * L2：距离，越小越好 → 1/(1+d)
 */
function toSimilarity(score: number, metric: string): number {
  if (!Number.isFinite(score)) {
    return 0;
  }

  if (metric === 'L2') {
    return 1 / (1 + Math.max(0, score));
  }

  return Math.max(0, Math.min(1, score));
}
