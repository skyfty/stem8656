<script lang="ts" setup>
import type { AdminExam } from '#/api';

import { onMounted, ref } from 'vue';

import { Card, Table, Tag } from 'ant-design-vue';

import { getAdminExams } from '#/api';

const rows = ref<AdminExam[]>([]);
const loading = ref(false);
onMounted(async () => {
  loading.value = true;
  try {
    rows.value = await getAdminExams();
  } finally {
    loading.value = false;
  }
});

const columns = [
  { dataIndex: 'title', key: 'title', title: '考试' },
  { dataIndex: 'organizationName', key: 'organizationName', title: '机构' },
  { dataIndex: 'mode', key: 'mode', title: '类型' },
  { dataIndex: 'questionCount', key: 'questionCount', title: '题数' },
  { dataIndex: 'durationMinutes', key: 'durationMinutes', title: '时长' },
  { dataIndex: 'status', key: 'status', title: '状态' },
];
</script>

<template>
  <div class="p-5">
    <Card title="考试管理">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="false" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'mode'">
            <Tag :color="record.mode === 'MOCK' ? 'blue' : 'purple'">
              {{ record.mode === 'MOCK' ? '模拟' : '正式' }}
            </Tag>
          </template>
          <template v-if="column.key === 'status'">
            <Tag :color="record.status === 'PUBLISHED' ? 'success' : 'default'">
              {{ record.status }}
            </Tag>
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
