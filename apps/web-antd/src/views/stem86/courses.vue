<script lang="ts" setup>
import type { AdminCourse } from '#/api';

import { onMounted, ref } from 'vue';

import { Button, Card, message, Table, Tag } from 'ant-design-vue';

import { getAdminCourses, updateCourseStatus } from '#/api';

const rows = ref<AdminCourse[]>([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    rows.value = await getAdminCourses();
  } finally {
    loading.value = false;
  }
}

async function setPublished(record: Record<string, any>, published: boolean) {
  const row = record as AdminCourse;
  await updateCourseStatus(row.id, published ? 'PUBLISHED' : 'DRAFT');
  await message.success(published ? '课程已发布' : '课程已转为草稿');
  await load();
}

onMounted(load);

const columns = [
  { dataIndex: 'title', key: 'title', title: '课程' },
  { dataIndex: 'organizationName', key: 'organizationName', title: '机构' },
  { dataIndex: 'subject', key: 'subject', title: '科目' },
  { dataIndex: 'visibility', key: 'visibility', title: '范围' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];
</script>

<template>
  <div class="p-5">
    <Card title="课程审核">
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
