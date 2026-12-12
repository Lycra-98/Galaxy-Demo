import { Module } from '@nestjs/common';
import { ExtendModule } from '@Lycra-98/galaxy/dist/extend/extend.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

/**
 * UserModule —— 人员管理功能域。
 *
 * imports: [ExtendModule]
 *   ★ 必须。UserService 要注入 DatabaseProvider，而它由框架的 ExtendModule 提供 ——
 *     Nest 的注入作用域是**模块级**的：「别处 exports 过」≠「我这儿能注入」。
 *
 *   踩过的报错（第一版没写这一行）：
 *     UnknownDependenciesException: Nest can't resolve dependencies of the
 *     UserService (?). Please make sure that the argument DatabaseProvider
 *     at index [0] is available in the UserModule module.
 *
 *   为什么 ConfigService 不用 import：框架的 ConfigModule 声明了 global: true。
 *   所以「哪些要 import」取决于框架侧那个模块是否 global：
 *     ConfigModule  → global  → 不用 import
 *     ExtendModule  → 普通模块 → 要 import
 *
 * exports: [UserService]
 *   AuthModule 要注入它做账号密码校验。
 */
@Module({
  imports: [ExtendModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
