<script lang="ts" setup>
import type { AdminUser } from '#/api';

import { onMounted, ref } from 'vue';

import { Button, Card, message, Table, Tag } from 'ant-design-vue';

import { getAdminUsers, updateUserStatus } from '#/api';

const loading = ref(false);
const rows = ref<AdminUser[]>([]);

async function load() {
  loading.value = true;
  try {
    rows.value = await getAdminUsers();
  } finally {
    loading.value = false;
  }
}

async function toggle(record: Record<string, any>) {
  const row = record as AdminUser;
  await updateUserStatus(row.id, row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE');
  await message.success('账号状态已更新');
  await load();
}

onMounted(load);

const columns = [
  { dataIndex: 'name', key: 'name', title: '姓名' },
  { dataIndex: 'phone', key: 'phone', title: '手机号（脱敏）' },
  { dataIndex: 'platformRole', key: 'platformRole', title: '平台角色' },
  { dataIndex: 'memberships', key: 'memberships', title: '机构身份' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];
</script>

<template>
  <div class="p-5">
    <Card title="用户管理">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="false" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'memberships'">
            <span v-for="item in record.memberships" :key="item.role" class="mr-2">
              <Tag>{{ item.organizationName }} / {{ item.role }}</Tag>
            </span>
          </template>
          <template v-if="column.key === 'status'">
            <Tag :color="record.status === 'ACTIVE' ? 'success' : 'error'">
              {{ record.status === 'ACTIVE' ? '正常' : '停用' }}
            </Tag>
          </template>
          <template v-if="column.key === 'actions'">
            <Button size="small" @click="toggle(record)">
              {{ record.status === 'ACTIVE' ? '停用' : '恢复' }}
            </Button>
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
