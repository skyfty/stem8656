<script lang="ts" setup>
import type { AdminQuestion } from '#/api';

import { onMounted, ref } from 'vue';

import { Card, Table, Tag } from 'ant-design-vue';

import { getAdminQuestions } from '#/api';

const rows = ref<AdminQuestion[]>([]);
const loading = ref(false);
onMounted(async () => {
  loading.value = true;
  try {
    rows.value = await getAdminQuestions();
  } finally {
    loading.value = false;
  }
});

const columns = [
  { dataIndex: 'title', key: 'title', title: '题目' },
  { dataIndex: 'organizationName', key: 'organizationName', title: '机构' },
  { dataIndex: 'subject', key: 'subject', title: '科目' },
  { dataIndex: 'type', key: 'type', title: '题型' },
  { dataIndex: 'answer', key: 'answer', title: '答案' },
];
</script>

<template>
  <div class="p-5">
    <Card title="全平台题库">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="false" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'type'">
            <Tag>{{ record.type }}</Tag>
          </template>
          <template v-if="column.key === 'answer'">
            {{ JSON.stringify(record.answer) }}
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
