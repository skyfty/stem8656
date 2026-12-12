<script lang="ts" setup>
import type { AdminCourseware } from '#/api';

import { onMounted, ref } from 'vue';

import { Button, Card, message, Table, Tag } from 'ant-design-vue';

import { getAdminCoursewares, updateCoursewareStatus } from '#/api';

const rows = ref<AdminCourseware[]>([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    rows.value = await getAdminCoursewares();
  } finally {
    loading.value = false;
  }
}

async function setPublished(record: Record<string, any>, published: boolean) {
  const row = record as AdminCourseware;
  await updateCoursewareStatus(row.id, published ? 'PUBLISHED' : 'DRAFT');
  await message.success(published ? '课件已发布' : '课件已转为草稿');
  await load();
}

onMounted(load);

const columns = [
  { dataIndex: 'title', key: 'title', title: '课件包' },
  { dataIndex: 'courseCount', key: 'courseCount', title: '课程数' },
  { dataIndex: 'organizationName', key: 'organizationName', title: '机构' },
  { dataIndex: 'subject', key: 'subject', title: '科目' },
  { dataIndex: 'visibility', key: 'visibility', title: '范围' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];
</script>

<template>
  <div class="p-5">
    <Card title="课件审核">
      <Table :columns="columns" :data-source="rows" :loading="loading" :pagination="false" row-key="id">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <Tag :color="record.published ? 'success' : 'default'">
              {{ record.published ? '已发布' : '草稿' }}
            </Tag>
          </template>
          <template v-if="column.key === 'actions'">
            <Button size="small" @click="setPublished(record, !record.published)">
              {{ record.published ? '下架' : '发布' }}
            </Button>
          </template>
        </template>
      </Table>
    </Card>
  </div>
</template>
