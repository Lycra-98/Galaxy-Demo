/**
 * 业务接口参数校验规则（JSON Schema）
 *
 * 框架侧对应：
 *   elpis-core/loader/router-schema.js  扫 cwd/app/router-schema/**\/*.js，挂到 app.routerSchema
 *   app/middleware/api-params-verify.js  用 Ajv 按 app.routerSchema[path][method] 校验
 *   校验失败 → HTTP 200 + { success:false, code:442, message:'request validate fail: ...' }
 *
 * 注意：query 里的值都是字符串，所以 page/size/id 要声明成 string，
 * 声明成 number 会直接被 Ajv 判失败
 */
module.exports = {
    '/api/proj/product/list': {
        get: {
            query: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    status: { type: 'string' },
                    page: { type: 'string' },
                    size: { type: 'string' }
                }
            }
        }
    },

    '/api/proj/product': {
        // 详情：id 必填
        get: {
            query: {
                type: 'object',
                properties: {
                    id: { type: 'string' }
                },
                required: ['id']
            }
        },

        // 新增：name 必填
        post: {
            body: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    price: { type: 'number' },
                    status: { type: 'string' }
                },
                required: ['name']
            }
        },

        // 修改：id 必填
        put: {
            body: {
                type: 'object',
                properties: {
                    id: { type: 'number' },
                    name: { type: 'string' },
                    price: { type: 'number' },
                    status: { type: 'string' }
                },
                required: ['id']
            }
        },

        // 删除：id 必填
        delete: {
            body: {
                type: 'object',
                properties: {
                    id: { type: 'number' }
                },
                required: ['id']
            }
        }
    }
};
