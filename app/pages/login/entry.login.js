import boot from '$elpisPages/boot.js';
import login from './login.vue';

// 复用框架的统一引导（element-plus / pinia / 暗色主题 css 都在 boot.js 里）
// 登录页不需要路由，boot 会直接 mount 到 #root
boot(login);
