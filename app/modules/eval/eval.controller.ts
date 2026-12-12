import { Controller, Get, Post } from '@nestjs/common';
import * as path from 'path';
import { BaseController } from '@Lycra-98/galaxy/dist/common/base/base.controller';
import { ConfigService } from '@Lycra-98/galaxy/dist/config/config.service';
import { RetrieverService } from '@Lycra-98/galaxy/dist/ai/rag/retriever.service';
import { EvalService } from './eval.service';

/** 配置缺省时的素材目录（与 config/config.default.js 的 ai.store.vector.fixturesPath 一致）。 */
const DEFAULT_FIXTURES_PATH = './data/fixtures';

/** 只取本控制器用到的那一小截配置形状。 */
interface AiVectorConfig {
  store?: { vector?: { fixturesPath?: string } };
}

/**
 * EvalController —— 评测报告出口 + 宿主的灌库端点。
 *
 * 路由：
 *   GET  api/eval/report  —— 只读，最近一次回归报告
 *   POST api/eval/ingest  —— 把素材目录灌进向量库
 *
 * 为什么报告不挂在 `api/ai/eval/...`：
 *   /api/ai/* 是框架的 AI 面（agent/run、trace、rag），评测报告是**业务仓自己的产物**，
 *   挂在业务前缀下，框架不需要认识它；这也正好对应任务板「框架无 /api/ai/eval」的验收。
 *
 * 为什么灌库端点由宿主自己开：
 *   灌库能力在框架的 RetrieverService 上（切分/向量化/写库都是框架的），
 *   但「允许灌哪个目录」是**宿主自己的决定**，所以端点落在业务侧。
 *   目录只从本仓配置读，**不接受请求体传路径** —— 否则刚拔掉的「任意目录读取」攻击面又装回来了。
 *
 * 注意请求链路上的两个守卫（框架全局注册，无需本模块声明）：
 *   ApiSignGuard  —— 要 s_t/s_sign 签名头（前端 $curl 自动带）
 *   AuthTokenGuard —— 要登录态（cookie 或 Bearer）
 * 所以页面用 $elpisCurl 直接调即可，不用额外处理鉴权。
 *
 * 跑批本身仍在终端（npm run eval），页面上只有「灌库」与「刷新报告」两个动作。
 */
@Controller('api/eval')
export class EvalController extends BaseController {
  constructor(
    private readonly evalService: EvalService,
    private readonly retrieverService: RetrieverService,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  /** GET /api/eval/report —— 报告不存在时返回空报告（success:true），让页面无需特判首次打开。 */
  @Get('report')
  async getReport() {
    try {
      return this.success(await this.evalService.readReport());
    } catch (error) {
      // 文件存在但读不动 / JSON 坏了：属于运维问题，50000 交给页面提示
      return this.fail(error instanceof Error ? error.message : String(error), 50000);
    }
  }

  /**
   * POST /api/eval/ingest —— 把配置里指定的素材目录入库。
   *
   * 没有 @Body()：请求体一概不看。目录只有一个来源 —— 本仓的
   * `ai.store.vector.fixturesPath`，前端/脚本都无法改变它。
   *
   * 出参 { ingested, chunks }：入库了几个文档、共写了几个片段。
   */
  @Post('ingest')
  async ingest() {
    const dir = this.resolveFixturesPath();

    try {
      const result = await this.retrieverService.ingestFromDirectory(dir);

      return this.success({
        ingested: result.ingested,
        chunks: result.chunks,
      });
    } catch (error) {
      return this.fail(error instanceof Error ? error.message : String(error), 50000);
    }
  }

  /** 素材目录：只读配置，缺省回落到约定目录；相对路径按进程工作目录解析。 */
  private resolveFixturesPath(): string {
    const configured = this.configService.get<AiVectorConfig>('ai')?.store?.vector?.fixturesPath;
    const dir =
      typeof configured === 'string' && configured.trim() !== ''
        ? configured.trim()
        : DEFAULT_FIXTURES_PATH;

    return path.isAbsolute(dir) ? dir : path.resolve(process.cwd(), dir);
  }
}
