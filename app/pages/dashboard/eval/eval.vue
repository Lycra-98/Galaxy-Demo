<template>
  <div class="eval-page">
    <header class="eval-page__head">
      <h2 class="eval-page__title">Agent 回归</h2>
      <p class="eval-page__desc">
        回归在终端跑 —— <code class="eval-page__code">npm run eval</code>，本页看最近一次报告。
      </p>
    </header>

    <div class="eval-page__toolbar">
      <button class="btn btn--ghost" type="button" :disabled="ingesting" @click="ingest">
        {{ ingesting ? '灌库中…' : '灌库' }}
      </button>
      <button class="btn btn--primary" type="button" :disabled="loading" @click="refreshReport">
        {{ loading ? '刷新中…' : '刷新报告' }}
      </button>

      <el-select v-model="filter" class="eval-page__filter" size="default" :teleported="false">
        <el-option label="全部用例" value="all" />
        <el-option label="仅失败" value="fail" />
      </el-select>
    </div>

    <p v-if="ingestHint" class="eval-page__hint">{{ ingestHint }}</p>
    <p v-if="error" class="eval-page__hint eval-page__hint--error">{{ error }}</p>

    <p v-if="report" class="eval-page__summary">
      <span>套件：{{ report.suite || '—' }}</span>
      <span>跑批时间：{{ formatTime(report.ranAt) }}</span>
      <span>通过 <b class="eval-page__pass">{{ report.passCount }}</b></span>
      <span>失败 <b class="eval-page__fail">{{ report.failCount }}</b></span>
    </p>

    <el-table v-if="report" :data="visibleResults" class="eval-page__table" size="default" stripe>
      <el-table-column prop="id" label="用例" min-width="180">
        <template #default="{ row }">
          <span class="eval-page__id">{{ row.id }}</span>
        </template>
      </el-table-column>

      <el-table-column label="结果" width="110">
        <template #default="{ row }">
          <span class="badge" :class="row.pass ? 'badge--pass' : 'badge--fail'">
            {{ row.pass ? 'pass' : 'fail' }}
          </span>
        </template>
      </el-table-column>

      <el-table-column label="原因" min-width="320">
        <template #default="{ row }">
          <span class="eval-page__reason">{{ row.reason || '—' }}</span>
        </template>
      </el-table-column>

      <template #empty>
        <span class="eval-page__reason">还没有报告。先在终端跑 npm run eval。</span>
      </template>
    </el-table>

    <p v-else-if="!loading" class="eval-page__reason">
      还没有报告。先在终端跑 npm run eval，再点「刷新报告」。
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import $curl from '$elpisCommon/curl.js';

const props = defineProps({
  // 业务接口前缀：/api/eval/report 与 /api/eval/ingest 都挂在这里。
  // 灌库端点由宿主自己开（框架只提供 RetrieverService），所以不再走 /api/ai。
  apiBase: {
    type: String,
    default: '/api'
  }
});

const report = ref(null);
const loading = ref(false);
const ingesting = ref(false);
const error = ref('');
const ingestHint = ref('');
const filter = ref('all');

const visibleResults = computed(() => {
  const results = report.value?.results ?? [];
  return filter.value === 'fail' ? results.filter((item) => !item.pass) : results;
});

const formatTime = (value) => {
  if (typeof value !== 'string' || value === '') {
    return '—';
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('zh-CN', { hour12: false });
};

const refreshReport = async () => {
  loading.value = true;
  error.value = '';

  try {
    const res = await $curl({ url: `${props.apiBase}/eval/report`, method: 'get' });

    if (res?.success) {
      report.value = res.data ?? null;
    } else {
      error.value = res?.message || '报告读取失败';
    }
  } finally {
    loading.value = false;
  }
};

const ingest = async () => {
  ingesting.value = true;
  ingestHint.value = '';
  error.value = '';

  try {
    const res = await $curl({
      url: `${props.apiBase}/eval/ingest`,
      method: 'post',
      timeout: 180000
    });

    if (res?.success) {
      const { ingested = 0, chunks = 0 } = res.data ?? {};
      ingestHint.value = `灌库完成：${ingested} 个文档 / ${chunks} 个片段`;
    } else {
      error.value = res?.message || '灌库失败';
    }
  } finally {
    ingesting.value = false;
  }
};

onMounted(refreshReport);
</script>

<style scoped>
/*
 * 为什么把浅色变量写死在页面里：
 * dashboard 的暗色皮肤通过父级 CSS 变量下发，Element Plus 会继承那套变量，
 * 于是表格/下拉在暗色壳里变成黑底黑字。这里把页面用到的几个 token 全部
 * 重置成浅色，再对 EP2 的内部节点补 :deep —— 只写 .el-input__inner 在
 * EP2 的下拉（.el-select__wrapper）上不生效。
 */
.eval-page {
  color-scheme: light;
  --el-text-color-primary: #111827;
  --el-text-color-regular: #374151;
  --el-bg-color: #fff;
  --el-fill-color-lighter: #f3f4f6;

  padding: 20px 24px;
  color: #374151;
  background: #fff;
}

.eval-page__head {
  margin-bottom: 14px;
}

.eval-page__title {
  margin: 0 0 6px;
  font-size: 18px;
  font-weight: 600;
  color: #111827;
}

.eval-page__desc {
  margin: 0;
  font-size: 14px;
  color: #374151;
}

.eval-page__code {
  padding: 1px 6px;
  border-radius: 4px;
  background: #f3f4f6;
  color: #111827;
  font-size: 13px;
}

.eval-page__toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 16px 0 10px;
}

.eval-page__filter {
  width: 140px;
  margin-left: auto;
}

/* 次按钮：白底细边框（比默认的 EP 按钮更克制） */
.btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.btn--ghost {
  background: #fff;
  border: 1px solid #d1d5db;
  color: #111827;
}

.btn--primary {
  background: #2563eb;
  border: 1px solid #2563eb;
  color: #fff;
}

.eval-page__hint {
  margin: 8px 0;
  font-size: 14px;
  color: #374151;
}

.eval-page__hint--error {
  color: #991b1b;
}

.eval-page__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 6px 0 12px;
  font-size: 14px;
  color: #111827;
}

.eval-page__pass {
  color: #065f46;
}

.eval-page__fail {
  color: #991b1b;
}

.eval-page__id {
  color: #111827 !important;
  font-weight: 500;
}

.eval-page__reason {
  color: #374151 !important;
  font-size: 14px;
}

.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.badge--pass {
  background: #d1fae5;
  color: #065f46;
}

.badge--fail {
  background: #fee2e2;
  color: #991b1b;
}

/* ── Element Plus 覆盖 ───────────────────────────────────────────── */

/* 下拉：EP2 的外壳是 .el-select__wrapper，不是 .el-input__inner */
.eval-page :deep(.el-select__wrapper) {
  background: #fff !important;
  box-shadow: 0 0 0 1px #d1d5db inset !important;
}

.eval-page :deep(.el-select__selected-item) {
  color: #111827 !important;
  font-size: 14px;
  font-weight: 500;
}

/* 表格：整表浅色，行/斑马纹/表头全部显式指定，避免父级暗色变量渗进来 */
.eval-page__table {
  --el-table-bg-color: #fff;
  --el-table-tr-bg-color: #fff;
  --el-table-header-bg-color: #f3f4f6;
  --el-table-text-color: #374151;
  --el-table-header-text-color: #111827;
  --el-fill-color-lighter: #f9fafb;

  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.eval-page__table :deep(tr.el-table__row) {
  background: #fff !important;
}

.eval-page__table :deep(tr.el-table__row--striped) {
  background: #f9fafb !important;
}

.eval-page__table :deep(td.el-table__cell) {
  background: inherit !important;
  color: #374151 !important;
  font-size: 14px;
}

.eval-page__table :deep(th.el-table__cell) {
  background: #f3f4f6 !important;
  color: #111827 !important;
  font-weight: 600;
}
</style>
