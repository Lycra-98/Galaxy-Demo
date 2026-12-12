import { SetMetadata } from '@nestjs/common';

/** 元数据键。Guard 用它判断「这个处理器是否允许匿名访问」。 */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * `@Public()` —— 标记某个处理器（或整个控制器）**不需要登录**。
 *
 * 与白名单的关系：
 *   白名单（AuthTokenGuard.WHITE_LIST）是 1.0 就有的路径级豁免；
 *   `@Public()` 是 Nest 侧新增的**声明式**豁免。
 *   两者必须**指向同一批接口**，否则会出现「路由说公开、守卫说要登录」的矛盾。
 *   现状对照：
 *     白名单 /api/auth/login    ↔  AuthController.login  @Public()
 *     白名单 /api/auth/logout   ↔  AuthController.logout @Public()
 *     白名单 /view/login        ↔  页面渲染，不是控制器方法，只能靠路径匹配
 *
 * 为什么两套都留着：
 *   页面（ViewController）是「一个方法服务所有页面」，没法给单个页面挂装饰器，
 *   所以路径白名单不能去掉；而控制器上挂 @Public() 比维护路径字符串更不容易写错。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
