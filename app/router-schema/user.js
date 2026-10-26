/**
 * 人员管理接口参数校验
 *
 * 注意 query 里的值都是字符串，所以 id/page/size 要声明成 string，
 * 声明成 number 会被 Ajv 直接判失败（442）
 */
module.exports = {
    '/api/proj/user/list': {
        get: {
            query: {
                type: 'object',
                properties: {
                    username: { type: 'string' },
                    role: { type: 'string' },
                    status: { type: 'string' },
                    page: { type: 'string' },
                    size: { type: 'string' }
                }
            }
        }
    },

    '/api/proj/user': {
        get: {
            query: {
                type: 'object',
                properties: { id: { type: 'string' } },
                required: ['id']
            }
        },

        post: {
            body: {
                type: 'object',
                properties: {
                    username: { type: 'string' },
                    name: { type: 'string' },
                    role: { type: 'string' },
                    status: { type: 'string' },
                    password: { type: 'string' }
                },
                required: ['username']
            }
        },

        put: {
            body: {
                type: 'object',
                properties: {
                    id: { type: 'number' },
                    name: { type: 'string' },
                    role: { type: 'string' },
                    status: { type: 'string' }
                },
                required: ['id']
            }
        },

        delete: {
            body: {
                type: 'object',
                properties: { id: { type: 'number' } },
                required: ['id']
            }
        }
    },

    '/api/proj/user/reset_password': {
        post: {
            body: {
                type: 'object',
                properties: {
                    id: { type: 'number' },
                    password: { type: 'string' }
                },
                required: ['id']
            }
        }
    }
};
