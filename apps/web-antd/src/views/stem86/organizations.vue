<script lang="ts" setup>
import type { AdminOrganization } from '#/api';

import { onMounted, ref } from 'vue';

import { Button, Card, message, Space, Table, Tag } from 'ant-design-vue';

import { getAdminOrganizations, updateOrganizationStatus } from '#/api';

const loading = ref(false);
const rows = ref<AdminOrganization[]>([]);

async function load() {
  loading.value = true;
  try {
    rows.value = await getAdminOrganizations();
  } finally {
    loading.value = false;
  }
}

async function toggle(record: Record<string, any>) {
  const row = record as AdminOrganization;
  const status = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
  await updateOrganizationStatus(row.id, status);
  await message.success('机构状态已更新');
  await load();
}

onMounted(load);

const columns = [
  { dataIndex: 'name', key: 'name', title: '机构' },
  { dataIndex: 'slug', key: 'slug', title: '标识' },
  { dataIndex: 'allowedEditors', key: 'editors', title: '开放环境' },
  { dataIndex: 'members', key: 'members', title: '成员数' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];
</script>

<template>
  <div class="p-5">
    <Card title="机构管理">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="false" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <Tag :color="record.status === 'ACTIVE' ? 'success' : 'error'">
              {{ record.status === 'ACTIVE' ? '启用' : '停用' }}
            </Tag>
          </template>
          <template v-if="column.key === 'actions'">
            <Space>
              <Button size="small" @click="toggle(record)">
                {{ record.status === 'ACTIVE' ? '停用' : '启用' }}
              </Button>
            </Space>
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
