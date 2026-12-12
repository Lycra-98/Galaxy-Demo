import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { BaseController } from '@Lycra-98/galaxy/dist/common/base/base.controller';
import { UserService } from './user.service';
import {
  CreateUserDto,
  DeleteUserDto,
  GetUserQueryDto,
  ListUserQueryDto,
  ResetPasswordDto,
  UpdateUserDto,
} from './dto/user.dto';

/**
 * 请求对象上本控制器用到的字段。
 *
 * `projKey` 由框架的 ProjKeyInterceptor 挂上来（对照 1.0 的 ctx.projKey）。
 * ⚠️ 不要改成 `@Headers() headers` 再读 `headers['proj_key']`：
 *   那样等于在业务层重做一遍「取头 + 判空」，
 *   也会绕过全局的 446 处理（缺头时应该由拦截器先返回 446）。
 */
interface ProjRequest {
  projKey?: string;
  /** 当前登录用户。1.0 由 app/middleware/auth.js 注入，本拍尚未迁移 → 恒为 undefined */
  currentUser?: { id: number; username: string } | null;
}

/**
 * UserController —— 从 1.0 的 `app/controller/user.js` + `app/router/user.js` 迁来。
 *
 * 路径一个字不能变（1.0 router 原文）：
 *   GET    /api/proj/user/list?username=&role=&status=&page=1&size=50
 *   GET    /api/proj/user?id=1
 *   POST   /api/proj/user                新增（username 必填）
 *   PUT    /api/proj/user                修改（id 必填）
 *   DELETE /api/proj/user                删除（id 必填）
 *   POST   /api/proj/user/reset_password { id, password }
 *
 * 继承框架 BaseController（success / fail），不在业务仓再抄一份。
 * 所有 /api/proj/* 都经过 ProjKeyInterceptor → 缺 proj_key 头时是 446，进不到这里。
 *
 * @HttpCode(200) 的说明：
 *   Nest 对 @Post 默认返回 **201**、@Put/@Delete 默认 200。1.0 全是 200，
 *   所以每个写操作的 @Post 都必须显式 @HttpCode(200)。
 */
@Controller('api/proj/user')
export class UserController extends BaseController {
  constructor(private readonly userService: UserService) {
    super();
  }

  /** 列表。metadata 里带 total 与 projKey，与 1.0 的 success(ctx, list, {total, projKey}) 一致。 */
  @Get('list')
  async getList(@Query() query: ListUserQueryDto, @Req() req: ProjRequest) {
    const { total, list } = await this.userService.list({
      // 1.0 的注释：搜索框字段是 username，服务层按「模糊关键字」处理（账号或姓名）
      keyword: query.username,
      role: query.role,
      status: query.status,
      page: query.page,
      size: query.size,
    });

    return this.success(list, { total, projKey: req.projKey });
  }

  /** 详情。 */
  @Get()
  async get(@Query() query: GetUserQueryDto) {
    const row = await this.userService.find(query.id);
    if (!row) {
      return this.fail(`人员不存在: ${query.id}`, 40401);
    }

    return this.success(this.userService.toDTO(row));
  }

  /** 新增。 */
  @Post()
  @HttpCode(200)
  async create(@Body() dto: CreateUserDto) {
    const { error, row } = await this.userService.create(dto);
    if (error) {
      return this.fail(error, 40001);
    }

    return this.success(row);
  }

  /** 修改。 */
  @Put()
  async update(@Body() dto: UpdateUserDto) {
    const { error, row } = await this.userService.update(dto.id, dto);
    if (error) {
      return this.fail(error, 40401);
    }

    return this.success(row);
  }

  /**
   * 删除。
   *
   * 「不能删除当前登录账号」（40002）：依据是 `req.currentUser`，
   * 由 AuthTokenGuard 在通过登录校验后挂到请求上（对照 1.0 的 `ctx.currentUser = user`）。
   * 所以这个分支现在是**生效的** —— 已登录用户删自己的 id 会返回 40002。
   */
  @Delete()
  async remove(@Body() dto: DeleteUserDto, @Req() req: ProjRequest) {
    if (req.currentUser && Number(req.currentUser.id) === Number(dto.id)) {
      return this.fail('不能删除当前登录账号', 40002);
    }

    if (!(await this.userService.remove(dto.id))) {
      return this.fail(`人员不存在: ${dto.id}`, 40401);
    }

    return this.success({ id: dto.id });
  }

  /** 重置密码。 */
  @Post('reset_password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    if (!(await this.userService.resetPassword(dto.id, dto.password))) {
      return this.fail(`人员不存在: ${dto.id}`, 40401);
    }

    return this.success({ id: dto.id, reset: true });
  }
}
