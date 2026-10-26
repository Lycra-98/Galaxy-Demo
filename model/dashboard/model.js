/**
 * 页面元数据「模型」—— 这个文件决定前端渲染出什么菜单、什么表格、什么表单。
 *
 * 框架侧对应：elpis/model/index.js
 *   · 扫 cwd/model/**\/*.js
 *   · 目录名 <modelKey> 里的 model.js → 模型骨架
 *   · 目录名 <modelKey>/project/<projKey>.js → 项目覆盖层（按 key 三态合并）
 *
 * 一个字段的 xxOption 决定它出现在哪个视图：
 *   tableOption       → el-table-column
 *   searchOption      → 搜索栏控件
 *   createFormOption  → 新建抽屉表单
 *   editFormOption    → 编辑抽屉表单
 *   detailPanelOption → 详情抽屉只读行
 */

const STATUS_ENUM = [
    { label: '在售', value: '在售' },
    { label: '下架', value: '下架' }
];

const ROLE_ENUM = [
    { label: '管理员', value: '管理员' },
    { label: '普通用户', value: '普通用户' }
];

const USER_STATUS_ENUM = [
    { label: '启用', value: '启用' },
    { label: '停用', value: '停用' }
];

module.exports = {
    // 模板类型（框架前端目前不读取，只是约定；真正分派靠 entry.<mode>.js 这个入口文件）
    mode: 'dashboard',
    name: '商品中心',
    desc: 'elpis part1 框架的 schema 驱动 CRUD 示例',
    icon: '',
    homePage: '/schema?key=product&proj_key=demo',

    menu: [
        {
            key: 'product',
            name: '商品列表',
            menuType: 'module',
            moduleType: 'schema',
            schemaConfig: {
                // 数据源基址，前端按 RESTful 拼：
                //   GET    {api}/list   列表
                //   GET    {api}?id=1   详情
                //   POST   {api}        新增
                //   PUT    {api}        修改
                //   DELETE {api}        删除
                // /api/proj/ 前缀会命中 projectHandler，要求带 proj_key 请求头
                api: '/api/proj/product',

                schema: {
                    type: 'object',
                    properties: {
                        id: {
                            type: 'number',
                            label: 'ID',
                            tableOption: { width: 80 },
                            detailPanelOption: {}
                        },
                        name: {
                            type: 'string',
                            label: '商品名称',
                            minLength: 2,
                            maxLength: 40,
                            tableOption: { minWidth: 200 },
                            searchOption: { comType: 'input', placeholder: '按名称模糊搜索' },
                            createFormOption: { comType: 'input', placeholder: '请输入商品名称' },
                            editFormOption: { comType: 'input', placeholder: '请输入商品名称' },
                            detailPanelOption: {}
                        },
                        price: {
                            type: 'number',
                            label: '价格',
                            minimum: 0,
                            maximum: 99999,
                            // toFixed 由 schema-table 渲染前处理
                            tableOption: { width: 120, toFixed: 2 },
                            createFormOption: { comType: 'inputNumber', placeholder: '请输入价格' },
                            editFormOption: { comType: 'inputNumber' },
                            detailPanelOption: {}
                        },
                        status: {
                            type: 'string',
                            label: '状态',
                            tableOption: { width: 110 },
                            // default 必须显式给空串：搜索版 select 在 mount 时会 fallback 到
                            // enumList[0].value，不给默认值会导致「一进页面就被过滤」
                            searchOption: { comType: 'select', default: '', enumList: STATUS_ENUM },
                            createFormOption: { comType: 'select', enumList: STATUS_ENUM },
                            editFormOption: { comType: 'select', enumList: STATUS_ENUM },
                            detailPanelOption: {}
                        }
                    },
                    // 只把 name 设为必填：数字字段设必填会踩框架的「0 被判为空」缺陷
                    required: ['name']
                },

                tableConfig: {
                    headerButtons: [
                        {
                            label: '新建商品',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'createForm' },
                            type: 'primary'
                        }
                    ],
                    rowButtons: [
                        {
                            label: '详情',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'detailPanel' },
                            link: true,
                            type: 'primary'
                        },
                        {
                            label: '编辑',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'editForm' },
                            link: true,
                            type: 'primary'
                        },
                        {
                            label: '删除',
                            eventKey: 'remove',
                            // 'schema::id' 表示「取当前行 rowData.id 作为参数值」
                            eventOption: { params: { id: 'schema::id' } },
                            link: true,
                            type: 'danger'
                        }
                    ]
                },

                searchConfig: {},

                // 键名必须与字段上的 <键名>Option 同名
                componentConfig: {
                    createForm: { title: '新建商品', saveBtnText: '保存' },
                    editForm: { mainKey: 'id', title: '编辑商品', saveBtnText: '保存' },
                    detailPanel: { mainKey: 'id', title: '商品详情' }
                }
            }
        },

        {
            key: 'user',
            name: '人员管理',
            menuType: 'module',
            moduleType: 'schema',
            schemaConfig: {
                // 受登录保护：app/middleware/auth.js 会拦 /api/proj/*
                api: '/api/proj/user',

                schema: {
                    type: 'object',
                    properties: {
                        id: {
                            type: 'number',
                            label: 'ID',
                            tableOption: { width: 80 },
                            detailPanelOption: {}
                        },
                        username: {
                            type: 'string',
                            label: '账号',
                            minLength: 3,
                            maxLength: 20,
                            tableOption: { minWidth: 140 },
                            searchOption: { comType: 'input', placeholder: '按账号/姓名模糊搜索' },
                            createFormOption: { comType: 'input', placeholder: '登录账号，创建后不可改' },
                            detailPanelOption: {}
                        },
                        name: {
                            type: 'string',
                            label: '姓名',
                            maxLength: 20,
                            tableOption: { minWidth: 120 },
                            createFormOption: { comType: 'input', placeholder: '请输入姓名' },
                            editFormOption: { comType: 'input', placeholder: '请输入姓名' },
                            detailPanelOption: {}
                        },
                        role: {
                            type: 'string',
                            label: '角色',
                            tableOption: { width: 120 },
                            searchOption: { comType: 'select', default: '', enumList: ROLE_ENUM },
                            createFormOption: { comType: 'select', enumList: ROLE_ENUM, default: '普通用户' },
                            editFormOption: { comType: 'select', enumList: ROLE_ENUM },
                            detailPanelOption: {}
                        },
                        status: {
                            type: 'string',
                            label: '状态',
                            tableOption: { width: 100 },
                            searchOption: { comType: 'select', default: '', enumList: USER_STATUS_ENUM },
                            createFormOption: { comType: 'select', enumList: USER_STATUS_ENUM, default: '启用' },
                            editFormOption: { comType: 'select', enumList: USER_STATUS_ENUM },
                            detailPanelOption: {}
                        },
                        lastLoginAt: {
                            type: 'string',
                            label: '最近登录',
                            tableOption: { width: 180 },
                            detailPanelOption: {}
                        },
                        createdAt: {
                            type: 'string',
                            label: '创建时间',
                            tableOption: { width: 180 },
                            detailPanelOption: {}
                        }
                    },
                    required: ['username']
                },

                tableConfig: {
                    headerButtons: [
                        {
                            label: '新增人员',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'createForm' },
                            type: 'primary'
                        }
                    ],
                    rowButtons: [
                        {
                            label: '详情',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'detailPanel' },
                            link: true,
                            type: 'primary'
                        },
                        {
                            label: '编辑',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'editForm' },
                            link: true,
                            type: 'primary'
                        },
                        {
                            label: '删除',
                            eventKey: 'remove',
                            eventOption: { params: { id: 'schema::id' } },
                            link: true,
                            type: 'danger'
                        }
                    ]
                },

                searchConfig: {},

                componentConfig: {
                    createForm: { title: '新增人员', saveBtnText: '保存' },
                    editForm: { mainKey: 'id', title: '编辑人员', saveBtnText: '保存' },
                    detailPanel: { mainKey: 'id', title: '人员详情' }
                }
            }
        }
    ]
};
