<template>
    <div class="login-page">
        <el-card class="login-card" shadow="always">
            <div class="brand">
                <!-- 必须用 :src 绑定：静态 src="/static/..." 会被 Vite 的 plugin-vue
                     当成模块去解析（webpack 不会），构建报 UNRESOLVED_IMPORT -->
                <img class="logo" :src="logoUrl" alt="logo" />
                <div class="brand-text">
                    <div class="brand-title">{{ appName }}</div>
                    <div class="brand-sub">登录</div>
                </div>
            </div>

            <el-form
                ref="formRef"
                :model="form"
                :rules="rules"
                label-position="top"
                @submit.prevent="onSubmit"
            >
                <el-form-item label="账号" prop="username">
                    <el-input
                        v-model="form.username"
                        placeholder="请输入账号"
                        size="large"
                        clearable
                        @keyup.enter="onSubmit"
                    />
                </el-form-item>

                <el-form-item label="密码" prop="password">
                    <el-input
                        v-model="form.password"
                        type="password"
                        placeholder="请输入密码"
                        size="large"
                        show-password
                        @keyup.enter="onSubmit"
                    />
                </el-form-item>

                <el-button
                    type="primary"
                    size="large"
                    class="submit-btn"
                    :loading="loading"
                    @click="onSubmit"
                >
                    登 录
                </el-button>
            </el-form>

            <div class="tips">
                <div class="tips-title">演示账号</div>
                <div><code>admin / admin123</code><span>管理员</span></div>
                <div><code>zhangsan / user123</code><span>普通用户</span></div>
                <div><code>wangwu / user123</code><span>已停用（会被拒绝）</span></div>
            </div>
        </el-card>
    </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import $curl from '$elpisCommon/curl.js';

// serverStart(options) 里的 name 会通过模板注入到 window.options
const appName = (window.options && window.options.name) || 'elpis-demo';

// 框架的静态资源由 Koa 从 app/public 提供，不能写成模板里的静态 src（见上方注释）
const logoUrl = '/static/logo.png';

const DEFAULT_REDIRECT = '/view/dashboard/schema?key=product&proj_key=demo';

const formRef = ref(null);
const loading = ref(false);
const form = reactive({ username: 'admin', password: '' });

const rules = {
    username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
    password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
};

/** 登录后跳转目标：只允许站内路径，避免开放重定向 */
const redirectTarget = () => {
    const raw = new URLSearchParams(location.search).get('redirect');
    if (!raw) { return DEFAULT_REDIRECT; }
    return raw.startsWith('/') && !raw.startsWith('//') ? raw : DEFAULT_REDIRECT;
};

const go = (url) => {
    location.replace(url);
};

const onSubmit = async () => {
    if (loading.value) { return; }

    const valid = await formRef.value.validate().catch(() => false);
    if (!valid) { return; }

    loading.value = true;

    // $curl 失败时会自己弹 ElMessage，并 resolve 出 { success, code, message }
    const res = await $curl({
        url: '/api/auth/login',
        method: 'post',
        data: { username: form.username.trim(), password: form.password },
        errorMessage: '登录失败，请检查账号或密码'
    });

    loading.value = false;

    if (!res || !res.success) { return; }

    ElMessage.success(`欢迎回来，${res.data.user.name}`);
    go(redirectTarget());
};

onMounted(async () => {
    // 已有有效 Cookie 就不用再看登录页了
    const res = await $curl({ url: '/api/auth/check', method: 'get' });
    if (res && res.success && res.data && res.data.authed) {
        go(redirectTarget());
    }
});
</script>

<style lang="less" scoped>
.login-page {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background:
        radial-gradient(circle at 20% 20%, rgba(64, 158, 255, 0.16), transparent 45%),
        radial-gradient(circle at 80% 70%, rgba(103, 194, 58, 0.12), transparent 40%),
        #141414;

    .login-card {
        width: 420px;
        border-radius: 14px;
        background-color: rgba(30, 30, 30, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.08);

        .brand {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 26px;

            .logo {
                width: 42px;
                height: 42px;
                border-radius: 50%;
            }

            .brand-title {
                font-size: 18px;
                font-weight: 600;
                line-height: 1.3;
            }

            .brand-sub {
                font-size: 12px;
                opacity: 0.55;
                margin-top: 2px;
            }
        }

        .submit-btn {
            width: 100%;
            margin-top: 6px;
        }

        .tips {
            margin-top: 22px;
            padding-top: 16px;
            border-top: 1px dashed rgba(255, 255, 255, 0.12);
            font-size: 12px;
            line-height: 1.9;
            opacity: 0.6;

            .tips-title {
                margin-bottom: 4px;
                opacity: 0.8;
            }

            code {
                margin-right: 8px;
                color: #7cb8ff;
            }
        }
    }
}
</style>
