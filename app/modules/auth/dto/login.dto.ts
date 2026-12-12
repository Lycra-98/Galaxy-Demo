import { IsString } from 'class-validator';

/**
 * 登录入参 —— 对照 1.0 的 `app/router-schema/auth.js`：
 *
 *   '/api/auth/login': { post: { body: {
 *       type: 'object',
 *       properties: { username: { type: 'string' }, password: { type: 'string' } },
 *       required: ['username', 'password'],
 *   } } }
 *
 * 由框架的全局 ValidationPipe 校验（对照 1.0 的 api-params-verify 中间件），
 * 失败返回 HTTP 200 + { success:false, code:442, message:'request validate fail: ...' }。
 *
 * 为什么是 class 不是 interface：
 *   interface 编译后被完全擦除，`design:paramtypes` 变成 Object，
 *   ValidationPipe 会直接跳过校验 —— 那样 `POST {}` 会一路走到 controller，
 *   最终返回 40101（用户名或密码错误）而不是 442。这是行为变更，不能接受。
 *
 * 为什么只写 @IsString()、不加 @IsNotEmpty()：
 *   1.0 的 schema 只声明 `type: 'string'` + `required`，语义是
 *   「**必须有这个字段**，且是字符串」，并不禁止空串：
 *     - 不传            → undefined，不是 string → 442（对应 required）
 *     - `{"username":""}` → 空串是 string     → 通过校验 → 走到业务分支
 *   这与 1.0 逐条对得上。加了 @IsNotEmpty() 会把后者也变成 442 —— 那是行为变更。
 */
export class LoginDto {
  /** 账号。必填（由 @IsString 对 undefined 不成立来保证「必填」）。 */
  @IsString()
  username!: string;

  /** 密码。必填，同上。 */
  @IsString()
  password!: string;
}
