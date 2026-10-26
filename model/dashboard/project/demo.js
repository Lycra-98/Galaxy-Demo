/**
 * 项目覆盖层 —— 文件名 demo.js 就是 projKey = 'demo'
 *
 * 框架侧对应：elpis/model/index.js 的 projectExtendModel()
 * 数组按 key 对齐，三态：
 *   model 有 + project 有 → 递归覆盖（修改）
 *   model 有 + project 无 → 原样保留（继承）
 *   model 无 + project 有 → 追加到末尾（新增）
 */
module.exports = {
    name: '商品中心（demo 项目）',
    desc: 'model 提供骨架，project 只覆盖差异',
    homePage: '/schema?key=product&proj_key=demo',

    menu: [
        // ① 修改：同 key 命中 model 的「商品列表」，只改显示名，
        //    它的 schemaConfig 会递归合并后完整保留
        { key: 'product', name: '商品总览' }

        // ② 其余项目未提及的菜单 → 继承
    ]
};
