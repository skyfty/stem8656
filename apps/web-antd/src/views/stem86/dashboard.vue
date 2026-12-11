<script lang="ts" setup>
import type { AdminStats, SystemHealth } from '#/api';

import { onMounted, ref } from 'vue';

import { Alert, Card, Col, Row, Spin, Statistic, Tag } from 'ant-design-vue';

import { getAdminStats, getSystemHealth } from '#/api';

defineOptions({ name: 'AdminDashboard' });

const loading = ref(true);
const stats = ref<AdminStats>();
const health = ref<SystemHealth>();

onMounted(async () => {
  try {
    [stats.value, health.value] = await Promise.all([
      getAdminStats(),
      getSystemHealth(),
    ]);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="p-5">
    <div class="mb-5">
      <h1 class="text-2xl font-semibold">平台数据概览</h1>
      <p class="mt-1 text-sm text-muted-foreground">
        机构、用户、教学内容与系统服务状态
      </p>
    </div>
    <Spin :spinning="loading">
      <Row :gutter="[16, 16]">
        <Col v-for="item in [
          ['机构', stats?.organizations],
          ['用户', stats?.users],
          ['教师', stats?.teachers],
          ['学员', stats?.students],
          ['课程', stats?.courses],
          ['题目', stats?.questions],
          ['已发布考试', stats?.activeExams],
          ['编程作品', stats?.projects],
        ]" :key="String(item[0])" :lg="6" :md="12" :sm="12" :xs="24">
          <Card>
            <Statistic :title="String(item[0])" :value="Number(item[1] ?? 0)" />
          </Card>
        </Col>
      </Row>
    </Spin>

    <Card class="mt-5" title="服务状态">
      <Row :gutter="[16, 16]">
        <Col :md="6" :xs="12">
          <div class="text-sm text-muted-foreground">MySQL</div>
          <Tag class="mt-2" :color="health?.database ? 'success' : 'error'">
            {{ health?.database ? '正常' : '异常' }}
          </Tag>
        </Col>
        <Col :md="6" :xs="12">
          <div class="text-sm text-muted-foreground">Redis</div>
          <Tag class="mt-2" :color="health?.redis ? 'success' : 'warning'">
            {{ health?.redis ? '已配置' : '未配置' }}
          </Tag>
        </Col>
        <Col :md="6" :xs="12">
          <div class="text-sm text-muted-foreground">Judge0</div>
          <Tag class="mt-2" :color="health?.judge0 ? 'success' : 'warning'">
            {{ health?.judge0 ? '可用' : '未启动' }}
          </Tag>
        </Col>
        <Col :md="6" :xs="12">
          <div class="text-sm text-muted-foreground">文件存储</div>
          <Tag class="mt-2" :color="health?.storage?.exists ? 'success' : 'warning'">
            {{ health?.storage?.exists ? '目录已就绪' : '待创建目录' }}
          </Tag>
        </Col>
      </Row>
      <Alert
        class="mt-4"
        message="当前为演示环境：验证码固定，Scratch 使用轻量编辑器；正式上线前应配置短信、Judge0 和独立密钥。"
        show-icon
        type="info"
      />
    </Card>
  </div>
</template>
