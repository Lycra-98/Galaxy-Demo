/**
 * 登录接口参数校验
 *
 * 框架侧：app/middleware/api-params-verify.js 用 Ajv 按 app.routerSchema 校验，
 * 失败返回 HTTP 200 + { success:false, code:442 }
 *
 * 没写进本文件的接口（logout / profile / check）不校验，直接通过。
 */
module.exports = {
    '/api/auth/login': {
        post: {
            body: {
                type: 'object',
                properties: {
                    username: { type: 'string' },
                    password: { type: 'string' }
                },
                required: ['username', 'password']
            }
        }
    }
};
