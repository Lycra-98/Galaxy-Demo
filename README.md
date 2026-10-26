# elpis-demo（part1 业务仓示例）

用它验证一件事：**你的 elpis 是一个「框架」，不是一个「能跑的项目」**。
这个仓里除了一登录页和一个头部用户面板，没有别的业务前端代码 —— 商品管理、人员管理的表格 / 搜索 / 表单
全部由框架根据 `model/` 的 schema 渲染出来。

| 登录页 | 商品总览 |
|--------|---------|
| ![login](docs/login.png) | ![dashboard](docs/dashboard.png) |

![人员管理](docs/user-manage.png)

## 和 elpis 仓的关系

```
D:\web\node_vue3\
├── elpis\        ← 框架（part1 分支）：内核 + loader + webpack 构建器 + 前端渲染器
└── elpis-demo\   ← 业务仓（本目录）：model + 业务接口 + 登录 + 2 个页面组件
```

`package.json` 里用 `"elpis": "file:../elpis"` 引用本地框架。改完框架要重新装一次才生效：

```bash
npm install --install-links
```

## 跑起来

前置：需要一个能连的 MySQL（本项目用 docker 起的，`root / admin`，端口 3306）。

```bash
# 1. 装依赖（会把 ../elpis 打包成一份副本装进来）
npm install --install-links

# 2. 建库建表 + 灌初始数据（幂等，可重复跑）
npm run db:init
# 要清空重来：npm run db:init -- --reset

# 3. 生成页面模板（产物落 app/public/dist/，共 4 个 .tpl）
npm run build:prod      # 一次性生产构建
# 或者 npm run build:dev  ← 起 webpack dev server(9002)，带 HMR，需要另开终端

# 4. 起 Koa（8080）
npm run dev
```

打开 <http://127.0.0.1:8080/> 会自动跳到登录页。

### 演示账号

| 账号 | 密码 | 角色 | 说明 |
|------|------|------|------|
| `admin` | `admin123` | 管理员 | 正常登录 |
| `zhangsan` | `user123` | 普通用户 | 正常登录 |
| `lisi` | `user123` | 普通用户 | 正常登录 |
| `wangwu` | `user123` | 普通用户 | **已停用**，登录返回 40102 |

## 数据落库（MySQL）

数据不是内存 mock，全落在 MySQL 的 `elpis_demo` 库里。

### 表的来龙去脉

```
db/schema.sql     建库建表的唯一事实来源（含索引 / 唯一键 / 时间戳）
db/init.js        npm run db:init 执行它：建库 → 建表 → 空表时灌种子数据
```

| 表 | 说明 |
|----|------|
| `demo_user` | 人员。`uk_username` 唯一索引；`salt` + `password_hash` 存 scrypt 派生结果（64 字符）；`last_login_at` 登录时更新 |
| `demo_product` | 商品。`price` 用 `DECIMAL(10,2)` 存，不丢精度 |

### 连接是怎么接上的

框架已经预留了位置，业务只需要写配置：

```js
// config/config.default.js
db: { client: 'mysql2', connection: { ... }, pool: { min: 0, max: 10 } }
```

```
elpis/app/extend/database.js   →  const { db } = app.config;
                                  return require('knex')(db);
elpis-core/loader/extend.js    →  app.database = <上面那个 knex 实例>
业务 service                    →  app.database('demo_user').where(...)
```

**业务代码不需要自己建连接池**，直接用 `app.database`。

### 为什么驱动是 mysql2 而不是 mysql

`mysql@2.18` 不支持 `caching_sha2_password`，而 MySQL 8.0.34 起弃用、**9.0 起彻底移除** `mysql_native_password`，
所以老驱动连新版本 MySQL 会直接握手失败。框架的依赖已从 `mysql` 换成 `mysql2`，`knex` 配 `client: 'mysql2'`。

### 为什么 service 全是 async

落库后方法都返回 Promise，controller 里必须 `await`；`authService.currentUser()` 也要回查用户表
（这样「账号被停用 / 被删」能立刻生效，不用等 token 过期），所以两个登录校验中间件也改成了 `await`。

### 自己验证「真的落库了」

```bash
# 应用接口写一条
curl -X POST http://127.0.0.1:8080/api/proj/product ...

# 绕开应用直接查库
docker exec -it hello-mysql mysql -uroot -padmin -e \
  "SELECT * FROM elpis_demo.demo_product ORDER BY id DESC LIMIT 3"

# 重启服务，数据还在 → 真落库
```

## 登录 / 登出 / 登录校验

用 **JWT + HttpOnly Cookie**。选 Cookie 而不是让前端传 `Authorization`，是因为
框架的 `$elpisCommon/curl.js` 是框架代码，它只会给 `/api/proj/*` 加 `proj_key`，不会加 token；
用 Cookie 的话 axios 同源请求自动带上，**框架前端一行都不用改**也照样受保护。
同时也支持 `Authorization: Bearer <token>`，方便 Postman / curl 调。

```
POST /api/auth/login    { username, password } → { token, user }  + Set-Cookie
POST /api/auth/logout                             清 Cookie
GET  /api/auth/profile                            当前登录用户（需登录）
GET  /api/auth/check                              { authed, user }，登录页判断是否已登录
```

两层校验：

| 层 | 文件 | 行为 |
|----|------|------|
| 页面 | `app/middleware/page-auth.js` | 访问 `/view/dashboard*` 未登录 → **302** 到 `/view/login?redirect=<原地址>` |
| 接口 | `app/middleware/auth.js` | 访问 `/api/proj/*`、`/api/auth/profile` 未登录 → `40100` |

两个中间件由本仓的 `app/middleware.js` 挂到 Koa，执行顺序是
**框架中间件 → 业务中间件 → router**，所以到业务这层时签名（445）、参数（442）、`proj_key`（446）都已经过了。

登出按钮走框架预留的头部扩展位 `$bussinessHeaderConfig`：

```
app/pages/widgets/header-container/header-config.js   → { userPanel: { component: UserPanel } }
app/pages/widgets/header-container/user-panel.vue     → 头像 + 姓名 + 角色 + 退出登录
```

## 人员管理

菜单 `/view/dashboard/schema?key=user&proj_key=demo`，schema 定义在 `model/dashboard/model.js` 的第二个菜单项。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/proj/user/list?username=&role=&status=&page=1&size=50` | 列表（`metadata.total` 是总数） |
| GET | `/api/proj/user?id=1` | 详情 |
| POST | `/api/proj/user` | 新增（`username` 必填，重复返回 40001） |
| PUT | `/api/proj/user` | 修改（`id` 必填） |
| DELETE | `/api/proj/user` | 删除（删自己返回 40002） |
| POST | `/api/proj/user/reset_password` | 重置密码 `{ id, password }` |

密码不存明文：`scrypt(password, salt)` 派生 32 字节，校验时用 `timingSafeEqual`。

## 目录职责

| 路径 | 作用 | 框架里的加载器 |
|------|------|---------------|
| `server.js` | 调用 `serverStart()` 启动 | `elpis/index.js` |
| `build.js` | 调用 `frontendBuild()` 构建 | `elpis/app/webpack/{dev,prod}.js` |
| `config/config.default.js` | 业务配置（`jwt.secret` / `db`） | `elpis-core/loader/config.js` |
| `model/dashboard/model.js` | 页面元数据：菜单 / schema / 表格 / 表单 | `elpis/model/index.js` |
| `model/dashboard/project/demo.js` | `proj_key=demo` 的项目覆盖层 | 同上 |
| `app/controller/{product,auth,user}.js` | 业务控制器 | `elpis-core/loader/controller.js` |
| `app/service/{product,auth,user}.js` | 业务服务（走 `app.database` 查 MySQL） | `elpis-core/loader/service.js` |
| `app/extend/format.js` | 时间格式化 → `app.format` | `elpis-core/loader/extend.js` |
| `app/lib/password.js` | scrypt 派生 / 校验（普通模块，不被 loader 扫） | — |
| `app/router/{product,auth,user}.js` | 业务路由 | `elpis-core/loader/router.js` |
| `app/router-schema/{product,auth,user}.js` | 参数校验规则 | `elpis-core/loader/router-schema.js` |
| `app/middleware.js` | 挂业务中间件 | `elpis-core/index.js` |
| `app/middleware/{auth,page-auth}.js` | 登录校验 | `elpis-core/loader/middleware.js` |
| `app/pages/login/` | 登录页（业务唯一的新增页面） | webpack 业务树扫描 |
| `app/pages/widgets/header-container/` | 头部用户面板 | `$bussinessHeaderConfig` 扩展位 |
| `db/schema.sql` | 建库建表 DDL | — |
| `db/init.js` | `npm run db:init` 执行：建库 + 建表 + 灌种子 | — |

> 本仓**故意不提供** `app/view/entry.tpl` 和 `app/webpack/`。
> 那些由框架提供——这也正是框架作为 npm 包被引用时需要成立的部分。

## 错误码速查

| 码 | 含义 | 来自 |
|----|------|------|
| 442 | 参数校验失败 | `api-params-verify.js`（Ajv + `router-schema`） |
| 445 | 签名非法或超时 | `api-sign-verify.js` |
| 446 | 缺 `proj_key` 头 | `project-handler.js` |
| 40001 | 账号已存在 | `app/controller/user.js` |
| 40002 | 不能删除当前登录账号 | `app/controller/user.js` |
| 40100 | 未登录或登录已过期 | `app/middleware/auth.js` |
| 40101 | 用户名或密码错误 | `app/controller/auth.js` |
| 40102 | 账号已停用 | `app/controller/auth.js` |
| 40401 | 资源不存在 | 各 controller |
| 50000 | 服务端异常 / 项目不存在 | `error-handler.js` / `project` controller |

所有 `/api/*` 都要签名（`s_t` + `s_sign`），前端用 `$curl` 会自己算好。

## 三个「按 part1 写法照搬会坏」的坑

这套代码在 part1 的依赖版本下能跑，在更新版本上要额外处理这三处——都已在本仓/框架里修好：

1. **glob v8 + Windows**：用 `path.sep` 拼出来的反斜杠 pattern 必须传 `{ windowsPathsNoEscape: true }`，否则匹配到 0 个文件（loader 全空、`modelList: 0`）。
2. **koa-router v12**：`router.get('*')` 和 `/view/:page/*` 要改成 `'(.*)'`，否则启动即抛 `Unexpected MODIFIER`。
3. **axios 1.x 是 ESM 优先**：`ProvidePlugin({ axios: 'axios' })` 注入的是命名空间对象，`axios.request` 会报 `is not a function`；要写 `['axios', 'default']`。

## 已知限制（演示级，生产要改）

- 没有迁移工具：建表走 `db/schema.sql`（只用 `CREATE TABLE IF NOT EXISTS`），改字段要自己写 ALTER 或 `--reset` 重来。真要演进建议上 `knex migrate`。
- DB 密码默认 `root/admin` 写在 `config/config.default.js`（可用 `DB_PASSWORD` 等环境变量覆盖），生产必须走环境变量 / 密钥管理。
- JWT 无状态，登出只是清 Cookie；**已签发的 token 在过期前仍然有效**。要真吊销得加黑名单（Redis）。
- `jwt.secret` 写死在 `config/config.default.js`，生产必须用环境变量注入。
- 没有角色权限控制（RBAC）：目前「管理员 / 普通用户」只是展示字段，接口没做差异化授权。
- token 过期后前端只会看到「网络异常」，需要刷新页面才会被 302 到登录页。
- 没有登录日志表 / 审计，只有 `demo_user.last_login_at` 一个字段。

## 推送到远端

```bash
git remote -v
# origin  https://git.code.tencent.com/caoqiang1/elpis-demo.git
```

⚠️ 远端仓需要先在 code.tencent.com 上创建（当前 `caoqiang1/elpis-demo` 还不存在），创建后再：

```bash
git push -u origin master
```
