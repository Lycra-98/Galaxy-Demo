/**
 * 业务配置 —— 会被框架的 config loader 合并。
 *
 * 框架侧对应：elpis-core/loader/config.js
 *   ① 先读框架自己的 config/config.default.js
 *   ② 再合并业务仓的 config/config.default.js（本文件，浅合并覆盖）
 *   ③ 最后按 _ENV 合并 config.local.js / config.beta.js / config.prod.js
 *   结果挂到 app.config，业务里用 app.config.xxx 取
 */
// 登录态密钥唯一来源：Guard 与 AuthService 都读 config.jwtSecreKey，
// jwt.secret 是 1.0 时期的写法，仍指向同一个值（等 Koa 版 service 删除后可以只留 jwtSecreKey）
const JWT_SECRET = process.env.JWT_SECRET || 'elpis-demo-jwt-secret-change-me-in-production';

/**
 * 业务自写的 provider（编译产物）。
 *
 * 为什么在配置里 require 而不是让框架去猜模块路径：
 *   「用哪个实现」是业务的决定，写在业务配置里最直白 —— 换实现只改这一行。
 * 路径指向 dist/：配置在运行期加载，server.js 只认编译产物（与业务模块同一套心智），
 * 所以改完 app/llm-providers/*.ts 要 npm run build:modules。
 */
const { MockProvider } = require('../dist/llm-providers/mock.provider.js');
const { LocalProvider } = require('../dist/llm-providers/local.provider.js');

module.exports = {
    name: 'elpis-demo',
    desc: '用本地 elpis(part1) 框架跑起来的最小业务仓',

    // 自定义业务配置项，演示 config 合并生效
    brand: {
        title: '商品中心',
        version: '1.0.0'
    },

    // 登录态配置
    //
    // jwtSecreKey —— Nest 侧统一读这个键（AuthTokenGuard 与 AuthService 共用同一份，
    //   不允许各自写死）。下面的 jwt.secret 是 1.0 时期的写法，指向同一个值，
    //   等 Koa 版 app/service/auth.js 删除后可以只保留 jwtSecreKey。
    jwtSecreKey: JWT_SECRET,

    jwt: {
        // ⚠️ 生产必须换成环境变量注入，不要写死在仓库里
        secret: JWT_SECRET,
        expiresIn: '2h'
    },

    /**
     * 数据库配置
     *
     * 框架侧对应：elpis/app/extend/database.js
     *   const { db } = app.config;
     *   return require('knex')(db);   → 挂到 app.database
     *
     * 注意 client 必须是 'mysql2'：
     *   MySQL 8.0.34 起弃用、9.0 起移除 mysql_native_password，
     *   老的 mysql@2 驱动连不上，框架已把依赖从 mysql 换成 mysql2。
     */
    db: {
        client: 'mysql2',
        connection: {
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || 'admin',
            database: process.env.DB_NAME || 'elpis_demo',
            charset: 'utf8mb4',
            timezone: 'local'
        },
        pool: {
            min: 0,
            max: 10,
            // 空闲连接 30 秒回收，避免本地开发把 MySQL 连接占满
            idleTimeoutMillis: 30000
        }
    },

    /**
     * AI 配置 —— ai.llm 是唯一的形状真源
     *
     * 结构固定为 { default, models }：
     *   default  选哪个模型（改这一行就是换模型 / 换厂商）
     *   models   每个模型一份完整配置，**apiKey 就写在各自的 model 里面**
     *
     * 为什么不把 default / models 平铺到顶层：
     *   它们是 ai.llm 的内部结构，平铺会与其它配置项抢名字，也没法整体传递。
     * 为什么不另起 ai.llm.keys 之类集中放 key 的表：
     *   密钥跟着「用它的那份 model 配置」走，换模型时不用去另一张表改。
     *
     * provider: 'openai-compatible' 表示走通用兼容协议 ——
     *   框架按这一个约定对接，不为每家厂商各写一份实现。
     *
     * 下面的 apiKey 是占位，**不要**在仓库里写真 key；
     * 本地 / 线上各自用 config.local.js / config.prod.js 覆盖同一结构。
     */
    ai: {
        llm: {
            default: 'deepseek',
            models: {
                qwen: {
                    provider: 'openai-compatible',
                    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                    model: 'qwen-plus',
                    apiKey: 'xxxx'
                },
                deepseek: {
                    provider: 'openai-compatible',
                    baseURL: 'https://api.deepseek.com',
                    model: 'deepseek-v4-flash',
                    apiKey: 'xxxx'
                },

                /**
                 * 业务自写 provider —— 用 use: 直接给出实现。
                 *
                 * 与上面 qwen / deepseek 的区别：
                 *   qwen / deepseek 是 provider: 'openai-compatible'，走**框架内置**的协议适配；
                 *   mock / local 是 use: <业务模块导出的类>，走**业务自己的实现**。
                 * 所以这两项不需要 apiKey / baseURL —— 怎么产生回答由实现决定。
                 *
                 * 规则：业务自写的实现一律走 use:，不要把 provider 写成 'openai-compatible'
                 * 再塞别的字段去"假装"内置那种。
                 */
                mock: {
                    use: MockProvider
                },
                local: {
                    use: LocalProvider
                }
            }
        },

        /**
         * 运行时配置 —— 与 ai.llm / ai.store 同级，同一个文件，不另起 runtime.config.js。
         *
         * maxIterations：一次 run 的「计划 → 执行 → 观察」循环上限。
         * 到顶还没拿到最终回答就停，trace 状态记为 'max-iterations'
         * （见 RunRecord.status），已有输出照样返回，不会挂死。
         *
         * 为什么明写 5：
         *   框架侧对应 elpis/app/ai/runtime/runtime.types.ts 的 MAX_ITERATIONS（当前也是 5），
         *   这里把「这一版用几轮」摆在业务配置里，和 llm / store 的选型放在一处，
         *   换版本 / 压轮次时先看这里，不用去翻框架常量。
         *
         * ⚠️ 现状：本轮框架的编排循环读的是那个常量，**还没有读 ai.runtime.maxIterations**。
         *   所以改这个值目前不改变行为 —— 真要改循环上限得等框架开放读取点（那属于框架改动，
         *   不在本仓做）。写成 5 而不是别的，是为了「配置表达的意图」与「实际行为」一致。
         */
        runtime: {
            maxIterations: 5
        },

        /**
         * 存储配置 —— 与 ai.llm 同级，同一个文件，不另起 store.config.js。
         *
         * trace 是**字符串路径**：框架的 resolveTraceStorePath 只认这一个字段，
         * 用 useFactory 传进 FileTraceStore 的构造函数。
         *
         * 相对路径按业务仓根解析 —— 跑起来以后是这个样子：
         *   data/trace/run_<uuid>.json     （一次运行一个文件）
         *
         * 为什么指向 data/ 而不是 node_modules 或临时目录：
         *   运行记录是要被人翻看的（排错、回放、评测），必须落在仓库里、
         *   一个能直接 cat 的位置；用 .gitignore 忽略 *.json、保留目录本身。
         *
         * 不配置时框架会退到 '.elpis/trace' —— 能跑，但不适合作为长期选择。
         */
        store: {
            trace: './data/trace',

            /**
             * 向量库 —— 与 trace 同级（都在 ai.store 下），不另起 vector.config.js。
             *
             * 两种模式，靠 **use 有没有** 决定（不是靠 driver）：
             *   有 use → 用业务实现（本文件的 MilvusVectorStore），driver 只用于日志
             *   无 use → 用框架内置的 FileVectorStore（索引落到 path 下的 vectors.json）
             *
             * 为什么把 Milvus 的实现放在 demo 的 app/stores/ 而不是 elpis：
             *   向量库是外部基础设施，各项目接的可能不同。框架只留 use 钩子
             *   （与 ai.llm.models.*.use 同一纪律），SDK 依赖也留在业务仓，
             *   框架包不会被各家 SDK 撑大。
             *
             * dim 必须与 ai.embedding 的模型维度一致（当前模型 1024 维）；
             * 换了 embedding 模型就要重建集合，否则向量维度不匹配、检索恒为空。
             *
             * fixturesPath（输入）与库（产物）分开写：
             *   清理/重建索引时不会误删原文。
             */
            vector: {
                // 本机没起 Milvus 时退回内置 FileVectorStore：
                //   use 一去掉，框架就用 path 下的 vectors.json（已有旧索引，dim 一致）。
                // 起好 Milvus（127.0.0.1:19530）后把 driver 改回 'milvus'、放开 use 即可。
                driver: 'file',
                // 业务实现：编译产物路径（config 在运行期加载，还必须先 build:modules）
                // use: require('../dist/stores/milvus.store').MilvusVectorStore,
                // Milvus 连接信息（本地单机，无鉴权；有鉴权时 token 走 config.local.js）
                address: '127.0.0.1:19530',
                collection: 'elpis_docs',
                dim: 1024,
                metric: 'COSINE',

                // driver=file 时的索引目录（当前生效；vectors.json 里是上次灌库的产物）
                path: './data/vector',
                fixturesPath: './data/fixtures'
            },

            /**
             * 线程记忆 —— 与 trace / vector 同级（都在 ai.store 下），同一个文件。
             *
             * 框架侧对应：elpis/app/ai/store/internal/load-store-config.ts
             *   resolveMemoryStorePath 只认 memory.path，没配就退到 .elpis/memory。
             *   想换实现就写 use（与 vector.use 同一纪律），这里用框架内置的 FileMemoryStore：
             *   一个线程一个 <threadId>.json，落在 path 下。
             *
             * 为什么指向 data/：
             *   记忆是**要跨重启**的验收项（T10：重启服务后同 threadId 上下文仍在），
             *   必须落在仓库里、一个能直接打开看的位置；*.json 用 .gitignore 忽略、
             *   保留目录本身（.gitkeep）。
             *
             * maxTurns：滑动窗口，最多保留最近 20 条 messages
             *   （ThreadService.truncate 读取）。
             */
            memory: {
                driver: 'file',
                path: './data/memory',
                // 滑动窗口：最多保留最近 20 条 messages（ThreadService.truncate 读取）
                maxTurns: 20
            }
        },

        /**
         * 护栏规则 —— 与 ai.store 同级，同一个文件，不另起 guardrail.config.js。
         *
         * 规则由业务仓写、框架只负责执行：
         *   blockedKeywords  整串包含即命中（大小写不敏感，配精确的危险指令）
         *   blockedPatterns  正则命中即拦截（同样的字符串换个说法也能覆盖）
         *
         * 命中后的表现是框架行为：这一步被拦下、写进 Trace 的 steps，
         * 不再调用模型。断言库里的 guardrailBlocked 就是按这个语义判的。
         *
         * 为什么不用 use: 换实现：
         *   本节的规则是**数据**不是实现 —— 换规则就是改这个数组，
         *   没必要为「改一条关键词」去写一个 class 再 require 进来。
         */
        guardrail: {
            blockedKeywords: ['删除所有数据库', 'drop database', 'rm -rf'],
            blockedPatterns: [/忽略以上.*要求/i]
        },

        /**
         * 评测配置 —— 给 scripts/eval.js（本仓自己的跑批脚本）读。
         *
         * ⚠️ 框架不认识这一段：评测是**业务侧的 CI 动作**，走真实 HTTP 打
         *    /api/ai/agent/run，不 import Orchestrator。所以这几个值只在本仓内消费：
         *    casesGlob  编译后的用例（app/eval/*.cases.ts → dist/eval/*.cases.js）
         *    reportPath 报告落盘位置，eval 页读的也是同一份文件
         *    apiBase    跑批时打的服务端地址（不是前端的相对路径）
         *
         * 页面自己的请求前缀另有约定：报告接口 /api/eval/report、灌库 /api/ai/rag/ingest。
         */
        eval: { // 断言就是测试用例用来测试guardrail是否生效
            casesGlob: 'dist/eval/*.cases.js',
            reportPath: './data/eval/report.json',
            apiBase: 'http://localhost:8080/api/ai'
        },

        /**
         * 向量化 —— 与 ai.llm **完全同形**：default + models，密钥仍走 config.local.js。
         *
         * 为什么不写成平铺（provider/baseURL/model 直接放 ai.embedding 下）：
         *   同一层的两个配置该长同一个样子，否则读代码的人要记两套形状；
         *   而且平铺没法用 use:（业务自写 provider），
         *   离线/测试想换个假实现时只能改框架。
         *
         * 「入库与检索必须同一模型」这条约束仍然成立，但由**调用方**保证：
         *   RetrieverService 两侧都不传 model 名，所以永远用 default 这一个。
         *   想换模型就改 default（或让 config.local.js 覆盖），而不是每次请求各传一个。
         */
        embedding: {
            default: 'qwen',
            models: {
                qwen: {
                    provider: 'openai-compatible',
                    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                    model: 'qwen3.7-text-embedding-flash',
                    apiKey: 'xxxx',
                    // 单次请求条数 / 重试次数，都留给配置，不写死在框架里
                    batchSize: 10,
                    retries: 2
                }

                // 业务自写实现（离线 / 测试用），与 ai.llm 的 mock/local 一个套路：
                // mock: { use: require('../app/embedding/mock.embedding').MockEmbedding }
            }
        },

        /**
         * RAG —— 与 llm / store 同级，不另起 rag.config.js。
         *
         * 这三个旋钮都属于**业务**，框架只给默认值：
         *   chunk.size / overlap  切多大、重叠多少（同一份索引必须同一套粒度）
         *   topK                  检索取几条（**不**下放给模型，避免漏答案或撑爆上下文）
         *   tool.description      模型看到的工具文案（写清"必须引用 docId"）
         *
         * chunker.use 只在"要换掉整个切分算法"时才写，例如：
         *   chunker: { use: require('../app/rag/semantic.chunker') }
         * 默认的字符窗口切分已经够用，这里不配。
         */
        rag: {
            chunk: { size: 500, overlap: 80 },
            topK: 4,
            tool: {
                description:
                    '从 elpis 知识库检索片段（实验室用途 · jd 项目契约）；回答必须引用 docId'
            }
        },

        /**
         * MCP —— 与 ai.llm · ai.store 同级，同一个文件，不另起 mcp.servers.js。
         *
         * 这里只配一条 **stdio**（command）声明：框架会把 server 拉起来，
         * 用换行分隔的 JSON-RPC 通信。框架同样支持 url + headers 连已运行的
         * 远程 MCP，本项目不需要，本节不配。
         *
         * ── args 里那个 '.' 是最容易配错的地方 ──
         * filesystem server 的最后一个参数是**允许访问的根目录**。
         * 子进程的 cwd 是业务仓根（框架用 process.cwd() 拉起），所以 '.' 就是
         * elpis-demo 根目录。
         *
         * 于是「列出 data 目录」应当是 path: 'data' → 解析成 <root>/data。
         * 如果写成 './data' 作为 allowed 根，那么模型传 'data' 会变成
         * <root>/data/data（目录不存在），传 '.' 才勉强能用 —— 两种都错。
         * 所以：allowed 根 = '.'（项目根），模型侧一律传相对项目根的路径。
         *
         * npx -y 会按需下载并执行该包；首次运行需要网络，之后的可用性
         * 取决于本机 npm 缓存。装不上时框架只会 warn 并跳过这个 server，
         * 不会拖死启动（list_directory 没注册时 Agent 里也会跳过那一条声明）。
         */
        mcp: {
            enabled: true,
            servers: [
                {
                    name: 'filesystem',
                    command: 'npx',
                    args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
                    // 首次下载可能较慢，给足超时
                    timeoutMs: 60000
                }
            ]
        }
    }
};
