# 项目配置（model）编写指南

> 本文是 RAG 的测试素材（fixture）。文中的约定只在这里写全，
> 用来验证「提问 → 检索 → 引用 docId」这条链路是真的。

## 目录约定

```
model/<modelKey>/model.js              领域骨架
model/<modelKey>/project/<projKey>.js  项目覆盖层（按 key 三态合并）
```

`projKey` 就是文件名（`jd.js` → `projKey = 'jd'`），由框架注入，不要手写。

## homePage 契约

`homePage` **不要**带 `/view/dashboard` 前缀。

框架会自己拼：

```js
window.location.replace(`http://${host}/view/dashboard${projectItem.homePage}`);
```

所以 `homePage: '/agent?proj_key=lab&key=project-assistant-chat'` 是对的；
写成 `/view/dashboard/agent?...` 会变成 `/view/dashboard/view/dashboard/agent`。

## 禁止双路径

**同一条路由不能有两种写法。** 例如菜单 `customConfig.path` 已经是 `/agent`，
那么 `homePage` 里就写 `/agent?...`，不要再写一次完整路径。

出现双路径的典型症状：

- 点菜单跳到 404 或 302 回登录页
- 刷新后地址栏里出现重复段（`/view/dashboard/view/dashboard/...`）

## 菜单 key 与顶部高亮

顶部菜单的高亮读的是 URL 里的 `key` 参数。
所以任何"跳到另一个页面"的按钮，都必须同时带上：

- `key`（目标菜单的 key）
- `proj_key`（当前项目）

只带其一会导致「页面切过去了，菜单还停在原来那一项」。

## 覆盖层的三态

| model | project | 结果 |
| --- | --- | --- |
| 有 | 有 | 递归覆盖（只改差异字段） |
| 有 | 无 | 继承 |
| 无 | 有 | 追加到末尾 |

数组按 `key` 对齐，所以覆盖菜单只写 `{ key: 'product', name: '商品总览' }` 即可，
不要重复写整棵 `schemaConfig`。
