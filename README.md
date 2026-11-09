# elpis-demo

`elpis` 框架的业务仓示例。**它不是项目骨架，而是接入框架的最小验证：**
业务只提供 `model/` 的页面元数据和 `app/modules/` 的后端接口，
表格 / 搜索 / 表单全部由框架按 schema 渲染。

## 一、接入框架

**1. 声明依赖**（`package.json`）

```json
"dependencies": { "elpis": "^1.0.0" }
```

框架包通过 **`npm link`** 按包名接入，`node_modules/elpis` 是指回 `../elpis` 的软链，
框架仓的改动立刻可见，不需要任何「同步/拷贝」脚本。首次接入（每台机器一次）：

```bash
cd ../elpis && npm link                 # 把框架登记进全局 node_modules
cd ../elpis-demo && npm link elpis      # 本仓 node_modules/elpis → ../elpis
npm install
```

代价有两条，写在这里免得踩：

- **软链不携带依赖**：npm 不会把框架的 `node_modules` 拍进本仓，所以本仓源码真正
  `import` 的包必须自己声明在 `dependencies` 里 —— `@nestjs/common`、`@nestjs/core`、
  `class-validator`、`jsonwebtoken`、`md5`、`mysql2`、`vue`、`vue-router`、`element-plus`、
  `@zilliz/milvus2-sdk-node`（`app/stores/milvus.store.ts` 用）。版本与框架仓对齐即可，
  这些不是「重复声明」，是本仓的直接依赖。
- 改完框架的服务端源码，要在 `../elpis` 里自己跑 `npm run build`，再重启本仓的 `dev`
  （`nodemon` 只 watch `dist/modules`）。

**2. 启动**（`server.js`，全部内容就这几行）

```js
process.env._ENV = process.env._ENV || 'local';
const { serverStart } = require('elpis');
serverStart({ name: 'elpis-demo 商品中心', homePage: '/view/dashboard' });
```

**3. 前端构建**（`build.js`）

```js
const env = process.argv.includes('--prod') ? 'production' : 'local';
require('elpis').frontendBuild(env);
```

**4. 编译业务模块**（`tsconfig.json` + `npm run build:modules`）

业务后端是 TypeScript，编译到 `dist/modules/**`。框架启动时按 `process.cwd()/dist/modules`
**自动扫描**并装载，所以**不需要在框架里登记任何模块名**。

> `server.js` 只认编译产物 —— 改完 `app/modules/**.ts` 必须重新 `build:modules`。

业务代码引用框架能力用深路径：

```ts
import { BaseController } from 'elpis/dist/common/base/base.controller';   // success / fail
import { ExtendModule } from 'elpis/dist/extend/extend.module';            // Database/Logger
import { ConfigService } from 'elpis/dist/config/config.service';          // 读配置
```

## 二、启动

前置：MySQL（`config/config.default.js` 里默认 `root/admin@127.0.0.1:3306`，库 `elpis_demo`）。

```bash
npm install
npm run db:init      # 建库建表 + 灌种子（幂等）
npm run dev          # 编译业务模块 → 起服务（8080）
```

`dev` 会起两个进程：`tsc -w`（编译 `app/modules`）和 `nodemon`（改完自动重启）。
改了框架服务端代码时：先在 `../elpis` 跑 `npm run build`，再重启本仓的 `dev`。

需要前端热更新时，另开一个终端：

```bash
npm run build:dev    # Vite dev server（9002）
```

生产：

```bash
npm run build        # 前端生产构建（框架产物请先在 ../elpis 跑 npm run build）
npm run prod         # _ENV=production 启动
```

| 脚本 | 作用 |
|---|---|
| `build:modules` | 只编译业务模块（`tsc -p tsconfig.json`） |
| `build:dev` / `build` | 只构建前端（dev server / 生产包） |

## 三、目录约定

```
app/modules/<name>/<name>.module.ts   ← 必须叫 *.module.js，且导出 <Name>Module
                <name>.controller.ts
                <name>.service.ts
                dto/*.dto.ts
config/config.default.js              业务配置（db / jwtSecreKey / name）
model/dashboard/                       页面元数据：菜单 / schema / 表格 / 表单
app/pages/                             业务自有页面（本仓只有登录页与用户面板）
app/lib/                               普通模块（不被编译，服务里用绝对路径 require）
app/public/                            静态资源与构建产物
db/                                    schema.sql + init.js
server.js / build.js                   两个入口
```

两条硬约定：

- **模块目录名要等于文件名**：`app/modules/product/product.module.ts` → `dist/modules/product/product.module.js`，框架按 `*.module.js` 扫。
- **`process.cwd()` 必须是业务仓根目录**：框架所有扫描（`dist/modules`、`model`、`app/public`）都以 cwd 为基准。

## 四、扩展

**加一个后端模块**（框架零改动）

```bash
mkdir app/modules/order
```

```
app/modules/order/order.module.ts      @Module({ imports: [ExtendModule], controllers: [...], providers: [...] })
app/modules/order/order.controller.ts  @Controller('api/proj/order')  extends BaseController
```

```bash
npm run build:modules   # 编译后框架自动装载
```

注意注入作用域：要用框架的 `DatabaseProvider` / `LoggerProvider` 就得 `imports: [ExtendModule]`；
`ConfigService` 不用 import（框架的 ConfigModule 是 global）。

**加一个页面**

```
app/pages/order/index.vue   →  构建后生成 entry.order.tpl  →  访问 /view/order
```

**加配置**：写进 `config/config.default.js`，业务里 `configService.get('xxx')` 读。
会按 `框架 default ← 业务 default ← config.${_ENV}.js ← serverStart 入参` 四层合并。

**加菜单/表格**：改 `model/dashboard/model.js` 的 schema，前端不用写代码。

**接口约定**：所有 `/api/*` 都要签名（框架 `curl.js` 自动加）；`/api/proj/*` 还要 `proj_key` 请求头；
失败一律 `HTTP 200` + 业务码（442/445/446/40100/40001/40401/50000 …），不靠 HTTP 状态码。
