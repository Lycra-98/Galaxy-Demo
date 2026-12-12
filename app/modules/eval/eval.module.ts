import { Module } from '@nestjs/common';
import { ExtendModule } from '@Lycra-98/galaxy/dist/extend/extend.module';
import { RagModule } from '@Lycra-98/galaxy/dist/ai/rag/rag.module';
import { EvalController } from './eval.controller';
import { EvalService } from './eval.service';

/**
 * EvalModule —— 回归报告 + 宿主灌库端点。
 *
 * imports：
 *   ExtendModule —— 与其它业务模块同一套装配（日志/数据库等扩展提供者都在里面）；
 *   RagModule    —— 只为拿到它 exports 的 RetrieverService（灌库/检索都在它身上）。
 *                  ConfigService 是全局模块，不用 import。
 *
 * 没有 exports：没有别的模块需要注入 EvalService。
 */
@Module({
  imports: [ExtendModule, RagModule],
  controllers: [EvalController],
  providers: [EvalService],
})
export class EvalModule {}
