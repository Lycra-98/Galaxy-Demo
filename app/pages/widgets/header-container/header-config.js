/**
 * 头部右侧扩展位
 *
 * 框架侧对应：elpis/app/pages/widgets/header-container/header-container.vue
 *   <component v-if="BusinessHeaderConfig?.userPanel" :is="BusinessHeaderConfig?.userPanel.component" />
 *
 * 这是框架预留的 5 个业务扩展位之一（$bussinessHeaderConfig，注意原拼写多一个 s）。
 * 业务仓不提供这个文件时，webpack 的 alias 会兜底到框架的 blank.js（空对象），
 * 头部右侧就是空的。
 */
import UserPanel from './user-panel.vue';

export default {
    userPanel: {
        component: UserPanel
    }
};
