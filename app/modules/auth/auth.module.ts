import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ExtendModule } from '@Lycra-98/galaxy/dist/extend/extend.module';
import { UserModule } from '../user/user.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthTokenGuard } from './auth-token.guard';

/**
 * AuthModule —— 登录 / 登出 + 全局登录态守卫。
 *
 * imports: [UserModule, ExtendModule]
 *   UserModule   —— 提供 UserService（校验密码、回查用户）
 *   ExtendModule —— 提供 LoggerProvider（AuthController 打日志用）
 *   注意 ConfigService **不用** import：框架的 ConfigModule 是 global。
 *
 * ── APP_GUARD 为什么写在这里 ──
 *   `{ provide: APP_GUARD, useClass: AuthTokenGuard }` 会把这个守卫注册成**全局守卫**，
 *   对它所在的整个应用生效 —— 也就是说挂在 AuthModule 的 providers 里，
 *   效果等价于 main.ts 里 app.useGlobalGuards()。
 *
 *   为什么不用 useGlobalGuards（框架侧那种写法）：
 *     AuthTokenGuard 依赖 AuthService（要查库、验签），需要容器注入。
 *     app.useGlobalGuards(new AuthTokenGuard(...)) 得手工把依赖传进去，
 *     等于在容器之外自己拼对象；APP_GUARD 走正常的 DI，依赖由 Nest 解析。
 *     框架的 ApiSignGuard 之所以能用 useGlobalGuards，是因为它只依赖 ConfigService，
 *     而 ConfigService 能直接从容器里 get 到。
 *
 *   为什么不做成「每个 Controller @UseGuards」：
 *     漏挂一个就裸奔且没有报错。全局注册是「默认安全」。
 */
@Module({
  imports: [UserModule, ExtendModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: APP_GUARD,
      useClass: AuthTokenGuard,
    },
  ],
})
export class AuthModule {}
