import type { SkillContext, SkillDefinition } from '@Lycra-98/galaxy/dist/ai/skill/skill.interface';
import { ModelService } from '@Lycra-98/galaxy/dist/modules/project/model.service';
import { ProjectService } from '@Lycra-98/galaxy/dist/modules/project/project.service';

/**
 * project-query —— 第一个真实技能。
 *
 * 它证明「框架的能力（技能注册/调用）」与「业务的数据（项目配置）」是怎么接上的：
 *   框架只认 SkillDefinition 这一个形状，完全不知道「项目」是什么；
 *   本文件把框架的 ProjectService 接进来，于是技能就能查到真数据。
 *
 * 数据来源：ProjectService → ModelService → 框架的 model/index.js 扫 cwd/model。
 * 所以它返回的是 model 目录里配置出来的**真实项目对象**（不是 mock，不是模型编的）。
 *
 * 与 1.0 的关系：
 *   1.0 的 ProjectService 是工厂 + 闭包持有 modelList；这里直接 new 一个实例，
 *   整个进程只建一次（等于闭包那份缓存），模型数据不会每次调用都重扫。
 */

/** 进程内只建一次，等价于 1.0 工厂里那个闭包。 */
let projectService: ProjectService | undefined;

function getProjectService(): ProjectService {
  if (!projectService) {
    projectService = new ProjectService(new ModelService());
  }

  return projectService;
}

/** 从技能入参里取 projKey；拿不到就给明确错误，不做兜底猜测。 */
function readProjKey(input: unknown): string {
  if (typeof input === 'object' && input !== null) {
    const raw = (input as Record<string, unknown>).projKey;

    if (typeof raw === 'string' && raw.trim() !== '') {
      return raw.trim();
    }
  }

  throw new Error('参数错误：需要 projKey（非空字符串），例如 { "projKey": "demo" }');
}

const projectQuerySkill: SkillDefinition = {
  name: 'project-query',

  // 给模型看的：一句话说清「能查到什么」，不写实现细节
  description: '按 projKey 查询项目配置（项目名称、菜单、首页地址），数据来自业务的 model 配置',

  inputSchema: {
    type: 'object',
    properties: {
      projKey: {
        type: 'string',
        description: '项目标识，例如 demo',
      },
    },
    required: ['projKey'],
  },

  // 参数显式标注类型：demo 开着 noImplicitAny，隐式 any 会编译失败
  async execute(input: unknown, ctx: SkillContext): Promise<unknown> {
    const projKey = readProjKey(input);

    const project = getProjectService().get(projKey);

    if (!project) {
      // 明确报「查不到」，而不是返回空对象 —— 让模型与调用方都能判断
      throw new Error(`项目不存在: ${projKey}（请检查 projKey 是否与 model 配置一致）`);
    }

    return project;
  },
};

export default projectQuerySkill;
