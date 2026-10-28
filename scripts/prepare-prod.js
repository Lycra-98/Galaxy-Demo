#!/usr/bin/env node
/**
 * 生产准备：一条命令备好所有产物（由 `npm run prod` 的 preprod 钩子自动调用）
 *
 * 三步顺序不能换：
 *   ① 编译框架服务端   elpis 的 TS → elpis/dist
 *   ② 同步拷贝         新 dist → demo/node_modules/elpis
 *   ③ 构建业务前端     demo 的 vite 生产包 → demo/app/public/dist
 *
 * 为什么 ② 必须在 ① 之后：
 *   前端构建用的是 node_modules/elpis 这份**拷贝**里的 vite 配置。
 *   先构建前端再编译服务端，前端就会用上一轮的旧框架代码。
 *
 * 为什么把三步收进一个脚本：
 *   对外只暴露 `dev` / `prod` 两条命令。细节留在这里，package.json 里不摊开。
 */

const { spawnSync } = require('child_process');
const path = require('path');

const demoRoot = path.resolve(__dirname, '..');
const elpisRoot = path.resolve(demoRoot, '..', 'elpis');

/** 统一的步骤执行器：失败就退出，输出直接透传（stdio: inherit）。 */
function run(label, command, args, cwd) {
  console.log(`\n▸ ${label}`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) {
    console.error(`✗ ${label} 启动失败: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`✗ ${label} 失败（退出码 ${result.status}）`);
    process.exit(result.status ?? 1);
  }
}

const startedAt = Date.now();

// ① 编译框架服务端
run('① 编译框架服务端 (nest build)', 'npm', ['run', 'build'], elpisRoot);

// ② 同步框架拷贝（脚本内部有指纹，无变化时会快速跳过）
run(
  '② 同步框架拷贝 → node_modules/elpis',
  'powershell',
  [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    path.join(demoRoot, 'scripts', 'sync-elpis.ps1'),
  ],
  demoRoot,
);

// ③ 构建业务前端（生产包 + .tpl）
run('③ 构建业务前端 (vite production)', 'node', ['build.js', '--prod'], demoRoot);

const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log(`\n✓ 生产产物就绪（${seconds}s）`);
console.log('  下一步：npm run prod    （production 环境启动 8080）');
