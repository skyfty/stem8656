<script lang="ts" setup>
import type { AdminAuditLog } from '#/api';

import { onMounted, ref } from 'vue';

import { Card, Table, Tag } from 'ant-design-vue';

import { getAdminAuditLogs } from '#/api';

const rows = ref<AdminAuditLog[]>([]);
const loading = ref(false);
onMounted(async () => {
  loading.value = true;
  try {
    rows.value = await getAdminAuditLogs();
  } finally {
    loading.value = false;
  }
});

const columns = [
  { dataIndex: 'createdAt', key: 'createdAt', title: '时间' },
  { dataIndex: 'actorName', key: 'actorName', title: '操作者' },
  { dataIndex: 'action', key: 'action', title: '动作' },
  { dataIndex: 'targetType', key: 'targetType', title: '对象类型' },
  { dataIndex: 'targetId', key: 'targetId', title: '对象 ID' },
];
</script>

<template>
  <div class="p-5">
    <Card title="审计中心">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="{ pageSize: 20 }" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'createdAt'">
            {{ new Date(record.createdAt).toLocaleString() }}
          </template>
          <template v-if="column.key === 'action'">
            <Tag>{{ record.action }}</Tag>
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
