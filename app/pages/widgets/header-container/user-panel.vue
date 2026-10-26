<template>
    <div v-if="user" class="user-panel">
        <span class="avatar">{{ avatarText }}</span>
        <span class="meta">
            <span class="name">{{ user.name }}</span>
            <span class="role">{{ user.role }}</span>
        </span>
        <el-button link type="danger" @click="onLogout">退出登录</el-button>
    </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import $curl from '$elpisCommon/curl.js';

const user = ref(null);

const avatarText = computed(() => {
    if (!user.value) { return ''; }
    return user.value.name.slice(-2);
});

const onLogout = async () => {
    const confirmed = await ElMessageBox.confirm(
        '确定要退出登录吗？',
        '提示',
        { type: 'warning', confirmButtonText: '退出', cancelButtonText: '取消' }
    ).catch(() => false);

    if (!confirmed) { return; }

    await $curl({ url: '/api/auth/logout', method: 'post', errorMessage: '退出失败' });

    ElMessage.success('已退出登录');
    location.replace('/view/login');
};

onMounted(async () => {
    const res = await $curl({ url: '/api/auth/profile', method: 'get' });
    if (res && res.success) {
        user.value = res.data;
    }
});
</script>

<style lang="less" scoped>
.user-panel {
    display: flex;
    align-items: center;
    gap: 8px;

    .avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        font-size: 11px;
        color: #fff;
        background: linear-gradient(135deg, #409eff, #6f42c1);
    }

    .meta {
        display: flex;
        flex-direction: column;
        line-height: 1.25;
        margin-right: 4px;

        .name {
            font-size: 13px;
        }

        .role {
            font-size: 11px;
            opacity: 0.55;
        }
    }
}
</style>
