import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';
import { ConfigService } from '@Lycra-98/galaxy/dist/config/config.service';

/** 一条用例的结果 —— 与 scripts/eval.js 写进报告的字段一一对应。 */
export interface EvalResultItem {
  /** 用例 id（cases 文件里的 id） */
  id: string;
  /** 是否通过 */
  pass: boolean;
  /** 失败原因；pass 时为空串 */
  reason?: string;
  /** 这次运行对应的 runId，可拿去 Trace 页回放 */
  runId?: string;
  /** 这次运行所属线程 */
  threadId?: string;
  /** 本用例耗时（毫秒） */
  durationMs?: number;
}

/** 报告整体 —— 与 scripts/eval.js 的 report 结构一致。 */
export interface EvalReport {
  /** 用例套件名（用例文件的 name） */
  suite: string;
  /** 跑批时间（ISO 串）；没有报告时为 null */
  ranAt: string | null;
  results: EvalResultItem[];
  passCount: number;
  failCount: number;
}

/** 没有报告时的空壳：页面不用为「第一次打开」写特判。 */
export function emptyReport(): EvalReport {
  return {
    suite: '',
    ranAt: null,
    results: [],
    passCount: 0,
    failCount: 0,
  };
}

/**
 * 评测报告的只读接口。
 *
 * 报告是**跑批脚本的产物**（scripts/eval.js → ai.eval.reportPath），
 * 这个 service 只负责读文件，不负责跑用例 ——
 * 跑批要起真实 HTTP、要登录、要几分钟，不属于一个 GET 请求该干的事。
 *
 * 路径同样从 config 读（与脚本共用 ai.eval.reportPath），
 * 不在代码里写第二份相对路径：两边指向同一个文件，页面才看得到同一份报告。
 */
@Injectable()
export class EvalService {
  constructor(private readonly configService: ConfigService) {}

  async readReport(): Promise<EvalReport> {
    const target = this.resolveReportPath();

    let raw: string;

    try {
      raw = await fs.readFile(target, 'utf8');
    } catch (error) {
      // 还没跑过 eval：返回空报告，而不是 500 —— 页面本来就要能显示「尚无数据」
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return emptyReport();
      }

      throw new Error(`评测报告读取失败：${(error as Error).message}`);
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`评测报告不是合法 JSON：${target}`);
    }

    return normalizeReport(parsed, target);
  }

  /** 报告落盘位置（相对路径按业务仓根解析，与脚本一致）。 */
  private resolveReportPath(): string {
    /**
     * ConfigService.get 只按顶层 key 取（不支持 'ai.eval.reportPath' 这种点号路径），
     * 所以先拿 ai 再往下走 —— 框架内部也是这么用的。
     */
    const ai = this.configService.get<{ eval?: { reportPath?: string } }>('ai');
    const configured = ai?.eval?.reportPath;
    const relative =
      typeof configured === 'string' && configured.trim() !== ''
        ? configured.trim()
        : './data/eval/report.json';

    return path.resolve(process.cwd(), relative);
  }
}

/**
 * 把磁盘上的 JSON 收敛成页面能直接渲染的形状。
 *
 * 报告是脚本写的，理论上形状固定；但「文件被手改过 / 旧版本跑批留下的」
 * 都可能发生，这里宁可退回空值也不把 undefined 漏给前端。
 */
function normalizeReport(value: unknown, target: string): EvalReport {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`评测报告格式不对（需要对象）：${target}`);
  }

  const report = value as Partial<EvalReport>;
  const results: EvalResultItem[] = Array.isArray(report.results) ? report.results : [];
  const passCount =
    typeof report.passCount === 'number'
      ? report.passCount
      : results.filter((item) => item?.pass).length;
  const failCount =
    typeof report.failCount === 'number' ? report.failCount : results.length - passCount;

  return {
    suite: typeof report.suite === 'string' ? report.suite : '',
    ranAt: typeof report.ranAt === 'string' ? report.ranAt : null,
    results: results.map((item) => ({
      id: String(item?.id ?? ''),
      pass: item?.pass === true,
      reason: typeof item?.reason === 'string' ? item.reason : '',
      runId: typeof item?.runId === 'string' ? item.runId : '',
      threadId: typeof item?.threadId === 'string' ? item.threadId : '',
      durationMs: typeof item?.durationMs === 'number' ? item.durationMs : undefined,
    })),
    passCount,
    failCount,
  };
}
