<script lang="ts" setup>
import type { SystemHealth } from '#/api';

import { onMounted, ref } from 'vue';

import { Alert, Card, Col, Descriptions, Row, Tag } from 'ant-design-vue';

import { getSystemHealth } from '#/api';

const health = ref<SystemHealth>();
onMounted(async () => {
  health.value = await getSystemHealth();
});
</script>

<template>
  <div class="p-5">
    <Card title="系统运维">
      <Row :gutter="[16, 16]">
        <Col :md="12" :xs="24">
          <Descriptions bordered :column="1" size="small" title="服务检查">
            <Descriptions.Item label="MySQL">
              <Tag :color="health?.database ? 'success' : 'error'">
                {{ health?.database ? '正常' : '异常' }}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Redis">
              <Tag :color="health?.redis ? 'success' : 'warning'">
                {{ health?.redis ? '已配置' : '未配置' }}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Judge0">
              <Tag :color="health?.judge0 ? 'success' : 'warning'">
                {{ health?.judge0 ? '可用' : '未启动' }}
              </Tag>
            </Descriptions.Item>
          </Descriptions>
        </Col>
        <Col :md="12" :xs="24">
          <Descriptions bordered :column="1" size="small" title="文件存储">
            <Descriptions.Item label="目录">
              {{ health?.storage?.configured }}
            </Descriptions.Item>
            <Descriptions.Item label="目录状态">
              {{ health?.storage?.exists ? '已存在' : '尚未创建' }}
            </Descriptions.Item>
          </Descriptions>
        </Col>
      </Row>
      <Alert
        class="mt-5"
        message="Judge0 当前为可选服务。未配置时，交互式 Python 仍可在浏览器运行，C++ 和正式代码判题会明确提示不可用。"
        show-icon
        type="info"
      />
    </Card>
  </div>
</template>
