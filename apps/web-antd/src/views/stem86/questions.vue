<script lang="ts" setup>
import type {
  AdminOrganization,
  AdminQuestion,
  AdminQuestionBankMeta,
  AdminQuestionCategory,
  AdminQuestionPackage,
  AdminWorkbookDetail,
} from '#/api';

import { computed, onMounted, reactive, ref } from 'vue';

import {
  Button,
  Card,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'ant-design-vue';

import {
  archiveAdminQuestion,
  archiveAdminQuestionCategory,
  archiveAdminQuestionPackage,
  archiveAdminWorkbook,
  createAdminQuestion,
  createAdminQuestionCategory,
  createAdminQuestionPackage,
  createAdminWorkbook,
  getAdminOrganizations,
  getAdminQuestionBankMeta,
  getAdminQuestionCategories,
  getAdminQuestionPackages,
  getAdminQuestions,
  getAdminWorkbook,
  setAdminWorkbookQuestions,
  updateAdminQuestion,
  updateAdminQuestionCategory,
  updateAdminQuestionPackage,
  updateAdminWorkbook,
} from '#/api';

const activeTab = ref('packages');
const loading = ref(false);
const packages = ref<AdminQuestionPackage[]>([]);
const questions = ref<AdminQuestion[]>([]);
const categories = ref<AdminQuestionCategory[]>([]);
const organizations = ref<AdminOrganization[]>([]);
const meta = ref<AdminQuestionBankMeta>({
  categories: [],
  examCategories: [],
  levels: [],
  subjects: [],
  years: [],
});
const keyword = ref('');

const organizationMap = computed(
  () => new Map(organizations.value.map((item) => [item.id, item.name])),
);
const flatCategories = computed(() => {
  const result: AdminQuestionCategory[] = [];
  const visit = (rows: AdminQuestionCategory[]) => {
    for (const row of rows) {
      result.push(row);
      visit(row.children ?? []);
    }
  };
  visit(categories.value);
  return result;
});

const packageOpen = ref(false);
const packageEditingId = ref<string>();
const packageForm = reactive({
  categoryIds: [] as string[],
  coverUrl: '',
  description: '',
  examCategory: '',
  levels: [] as string[],
  status: 'DRAFT',
  subject: '',
  tenantId: '',
  title: '',
  year: new Date().getFullYear(),
});

const workbookOpen = ref(false);
const workbookPackage = ref<AdminQuestionPackage>();
const workbookNewTitle = ref('');

const workbookEditorOpen = ref(false);
const workbookLoading = ref(false);
const workbook = ref<AdminWorkbookDetail>();
const workbookForm = reactive({ description: '', title: '' });
const selectedQuestionIds = ref<string[]>([]);

const questionOpen = ref(false);
const questionEditingId = ref<string>();
const questionForm = reactive({
  answer: '',
  content: '',
  difficulty: 'EASY',
  editorKind: '',
  explanation: '',
  knowledgePoint: '',
  options: '',
  points: 10,
  status: 'PUBLISHED',
  tenantId: '',
  title: '',
  type: 'SINGLE',
});

const categoryOpen = ref(false);
const categoryEditingId = ref<string>();
const categoryForm = reactive({
  name: '',
  parentId: undefined as string | undefined,
  sortOrder: 0,
  status: 'PUBLISHED',
});

async function load() {
  loading.value = true;
  try {
    const [packagePage, questionPage, categoryRows, organizationRows, bankMeta] =
      await Promise.all([
        getAdminQuestionPackages(
          `pageSize=60${keyword.value ? `&keyword=${encodeURIComponent(keyword.value)}` : ''}`,
        ),
        getAdminQuestions('pageSize=60'),
        getAdminQuestionCategories(true),
        getAdminOrganizations(),
        getAdminQuestionBankMeta(),
      ]);
    packages.value = packagePage.items;
    questions.value = questionPage.items;
    categories.value = categoryRows;
    organizations.value = organizationRows;
    meta.value = bankMeta;
  } finally {
    loading.value = false;
  }
}

function resetPackageForm() {
  packageEditingId.value = undefined;
  Object.assign(packageForm, {
    categoryIds: [],
    coverUrl: '',
    description: '',
    examCategory: meta.value.examCategories[0] ?? '',
    levels: [],
    status: 'DRAFT',
    subject: meta.value.subjects[0] ?? '',
    tenantId: organizations.value[0]?.id ?? '',
    title: '',
    year: new Date().getFullYear(),
  });
}

function openPackage(row?: AdminQuestionPackage | Record<string, any>) {
  resetPackageForm();
  if (row) {
    const item = row as AdminQuestionPackage;
    packageEditingId.value = item.id;
    Object.assign(packageForm, {
      categoryIds: item.categories.map((category) => category.id),
      coverUrl: item.coverUrl ?? '',
      description: item.description,
      examCategory: item.examCategory,
      levels: item.levels,
      status: item.status,
      subject: item.subject,
      tenantId: item.tenantId,
      title: item.title,
      year: item.year,
    });
  }
  packageOpen.value = true;
}

async function savePackage() {
  if (!packageForm.title.trim() || !packageForm.tenantId) {
    await message.warning('请填写名称并选择目标机构');
    return;
  }
  const body = {
    ...packageForm,
    coverUrl: packageForm.coverUrl || null,
  };
  if (packageEditingId.value) {
    await updateAdminQuestionPackage(packageEditingId.value, body);
  } else {
    await createAdminQuestionPackage({ ...body, status: 'DRAFT' });
  }
  await message.success('练习包已保存');
  packageOpen.value = false;
  await load();
}

async function togglePackage(
  row: AdminQuestionPackage | Record<string, any>,
) {
  const item = row as AdminQuestionPackage;
  await updateAdminQuestionPackage(item.id, {
    status: item.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
  });
  await message.success(
    item.status === 'PUBLISHED' ? '练习包已撤回' : '练习包已发布',
  );
  await load();
}

async function removePackage(id: string) {
  await archiveAdminQuestionPackage(id);
  await message.success('练习包已归档');
  await load();
}

function openWorkbookList(
  row: AdminQuestionPackage | Record<string, any>,
) {
  workbookPackage.value = row as AdminQuestionPackage;
  workbookNewTitle.value = '';
  workbookOpen.value = true;
}

async function createWorkbook() {
  if (!workbookPackage.value || !workbookNewTitle.value.trim()) return;
  await createAdminWorkbook(workbookPackage.value.id, {
    title: workbookNewTitle.value,
  });
  await message.success('练习册已创建');
  workbookNewTitle.value = '';
  await load();
  workbookPackage.value = packages.value.find(
    (item) => item.id === workbookPackage.value?.id,
  );
}

async function openWorkbook(id: string) {
  workbookEditorOpen.value = true;
  workbookLoading.value = true;
  try {
    workbook.value = await getAdminWorkbook(id);
    workbookForm.title = workbook.value.title;
    workbookForm.description = workbook.value.description;
    selectedQuestionIds.value = workbook.value.items.map((item) => item.id);
  } finally {
    workbookLoading.value = false;
  }
}

async function saveWorkbook() {
  if (!workbook.value) return;
  await updateAdminWorkbook(workbook.value.id, workbookForm);
  await setAdminWorkbookQuestions(
    workbook.value.id,
    selectedQuestionIds.value,
  );
  await message.success('练习册与题目顺序已保存');
  workbookEditorOpen.value = false;
  await load();
}

async function toggleWorkbook(row: { id: string; status: string }) {
  await updateAdminWorkbook(row.id, {
    status: row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
  });
  await message.success('练习册状态已更新');
  await load();
  workbookPackage.value = packages.value.find(
    (item) => item.id === workbookPackage.value?.id,
  );
}

async function removeWorkbook(id: string) {
  await archiveAdminWorkbook(id);
  await message.success('练习册已归档');
  await load();
  workbookPackage.value = packages.value.find(
    (item) => item.id === workbookPackage.value?.id,
  );
}

function resetQuestionForm() {
  questionEditingId.value = undefined;
  Object.assign(questionForm, {
    answer: '',
    content: '',
    difficulty: 'EASY',
    editorKind: '',
    explanation: '',
    knowledgePoint: '',
    options: '',
    points: 10,
    status: 'PUBLISHED',
    tenantId: organizations.value[0]?.id ?? '',
    title: '',
    type: 'SINGLE',
  });
}

function openQuestion(row?: AdminQuestion | Record<string, any>) {
  resetQuestionForm();
  if (row) {
    const item = row as AdminQuestion;
    questionEditingId.value = item.id;
    Object.assign(questionForm, {
      answer: Array.isArray(item.answer)
        ? item.answer.join(',')
        : String(item.answer ?? ''),
      content: item.content,
      difficulty: item.difficulty,
      editorKind: item.editorKind,
      explanation: item.explanation ?? '',
      knowledgePoint: item.knowledgePoint,
      options: item.options.join('\n'),
      points: item.points ?? 10,
      status: item.status,
      title: item.title,
      type: item.type,
    });
  }
  questionOpen.value = true;
}

async function saveQuestion() {
  if (!questionForm.title.trim() || !questionForm.tenantId) {
    await message.warning('请填写标题并选择机构');
    return;
  }
  let answer: unknown = questionForm.answer;
  if (questionForm.type === 'MULTIPLE') {
    answer = questionForm.answer
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  } else if (questionForm.type === 'JUDGE') {
    answer = ['true', '正确', '对'].includes(questionForm.answer.trim());
  } else if (questionForm.type === 'PROGRAMMING') {
    answer = null;
  }
  const body = {
    ...questionForm,
    answer,
    options: questionForm.options
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean),
  };
  if (questionEditingId.value) {
    await updateAdminQuestion(questionEditingId.value, body);
  } else {
    await createAdminQuestion(body);
  }
  await message.success('题目已保存');
  questionOpen.value = false;
  await load();
}

async function removeQuestion(id: string) {
  await archiveAdminQuestion(id);
  await message.success('题目已归档');
  await load();
}

function resetCategoryForm() {
  categoryEditingId.value = undefined;
  Object.assign(categoryForm, {
    name: '',
    parentId: undefined,
    sortOrder: 0,
    status: 'PUBLISHED',
  });
}

function openCategory(
  row?: AdminQuestionCategory | Record<string, any>,
) {
  resetCategoryForm();
  if (row) {
    const item = row as AdminQuestionCategory;
    categoryEditingId.value = item.id;
    Object.assign(categoryForm, {
      name: item.name,
      parentId: item.parentId ?? undefined,
      sortOrder: item.sortOrder,
      status: item.status,
    });
  }
  categoryOpen.value = true;
}

async function saveCategory() {
  if (!categoryForm.name.trim()) return;
  if (categoryEditingId.value) {
    await updateAdminQuestionCategory(categoryEditingId.value, categoryForm);
  } else {
    await createAdminQuestionCategory(categoryForm);
  }
  await message.success('分类已保存');
  categoryOpen.value = false;
  await load();
}

async function removeCategory(id: string) {
  await archiveAdminQuestionCategory(id);
  await message.success('分类已归档');
  await load();
}

onMounted(load);

const packageColumns = [
  { dataIndex: 'title', key: 'title', title: '练习包' },
  { dataIndex: 'tenantId', key: 'organization', title: '机构' },
  { dataIndex: 'subject', key: 'subject', title: '科目' },
  { dataIndex: 'examCategory', key: 'exam', title: '考试/比赛' },
  { dataIndex: 'year', key: 'year', title: '年份' },
  { dataIndex: 'workbookCount', key: 'workbooks', title: '练习册' },
  { dataIndex: 'questionCount', key: 'questions', title: '题目' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];

const questionColumns = [
  { dataIndex: 'title', key: 'title', title: '题目' },
  { dataIndex: 'type', key: 'type', title: '题型' },
  { dataIndex: 'knowledgePoint', key: 'knowledgePoint', title: '知识点' },
  { dataIndex: 'difficulty', key: 'difficulty', title: '难度' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'usage', title: '使用练习包' },
  { key: 'actions', title: '操作' },
];

const categoryColumns = [
  { dataIndex: 'name', key: 'name', title: '分类' },
  { dataIndex: 'path', key: 'path', title: '完整路径' },
  { dataIndex: 'sortOrder', key: 'sortOrder', title: '排序' },
  { dataIndex: 'status', key: 'status', title: '状态' },
  { key: 'actions', title: '操作' },
];
</script>

<template>
  <div class="p-5">
    <Card title="全平台题库">
      <Tabs v-model:active-key="activeTab" type="card">
        <Tabs.TabPane key="packages" tab="练习包">
          <div class="mb-4 flex flex-wrap items-center gap-2">
            <Input
              v-model:value="keyword"
              allow-clear
              placeholder="搜索练习包名称或简介"
              style="max-width: 320px"
              @press-enter="load"
            />
            <Button @click="load">搜索</Button>
            <Button type="primary" @click="openPackage()">新建练习包</Button>
          </div>
          <Table
            :columns="packageColumns"
            :data-source="packages"
            :loading="loading"
            :pagination="{ pageSize: 12 }"
            row-key="id"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'organization'">
                {{ organizationMap.get(record.tenantId) ?? record.tenantId }}
              </template>
              <template v-if="column.key === 'status'">
                <Tag
                  :color="
                    record.status === 'PUBLISHED'
                      ? 'success'
                      : record.status === 'ARCHIVED'
                        ? 'default'
                        : 'warning'
                  "
                >
                  {{
                    record.status === 'PUBLISHED'
                      ? '已发布'
                      : record.status === 'ARCHIVED'
                        ? '已归档'
                        : '草稿'
                  }}
                </Tag>
              </template>
              <template v-if="column.key === 'actions'">
                <Space wrap>
                  <Button size="small" @click="openPackage(record)">
                    编辑
                  </Button>
                  <Button size="small" @click="openWorkbookList(record)">
                    练习册
                  </Button>
                  <Button
                    v-if="record.status !== 'ARCHIVED'"
                    size="small"
                    @click="togglePackage(record)"
                  >
                    {{ record.status === 'PUBLISHED' ? '撤回' : '发布' }}
                  </Button>
                  <Popconfirm
                    title="归档后可保留历史练习记录，确认继续？"
                    @confirm="removePackage(record.id)"
                  >
                    <Button danger size="small">归档</Button>
                  </Popconfirm>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <Tabs.TabPane key="questions" tab="全部题目">
          <div class="mb-4 flex items-center justify-between">
            <span class="text-sm text-gray-500">
              共 {{ questions.length }} 道可复用题目
            </span>
            <Button type="primary" @click="openQuestion()">新建题目</Button>
          </div>
          <Table
            :columns="questionColumns"
            :data-source="questions"
            :loading="loading"
            :pagination="{ pageSize: 15 }"
            row-key="id"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'type'">
                <Tag>{{ record.type }}</Tag>
              </template>
              <template v-if="column.key === 'status'">
                <Tag :color="record.status === 'PUBLISHED' ? 'success' : 'default'">
                  {{ record.status === 'PUBLISHED' ? '已发布' : '草稿/归档' }}
                </Tag>
              </template>
              <template v-if="column.key === 'usage'">
                {{ record.packageUsage?.length ?? 0 }} 个练习包
              </template>
              <template v-if="column.key === 'actions'">
                <Space>
                  <Button size="small" @click="openQuestion(record)">
                    编辑
                  </Button>
                  <Popconfirm
                    title="归档这道题？历史练习记录仍会保留。"
                    @confirm="removeQuestion(record.id)"
                  >
                    <Button danger size="small">归档</Button>
                  </Popconfirm>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <Tabs.TabPane key="categories" tab="知识分类">
          <div class="mb-4 flex items-center justify-between">
            <span class="text-sm text-gray-500">
              分类为全平台统一维护，教师只能选择
            </span>
            <Button type="primary" @click="openCategory()">新建分类</Button>
          </div>
          <Table
            :columns="categoryColumns"
            :data-source="categories"
            :loading="loading"
            :pagination="false"
            row-key="id"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'status'">
                <Tag :color="record.status === 'PUBLISHED' ? 'success' : 'default'">
                  {{ record.status === 'PUBLISHED' ? '可用' : '已归档' }}
                </Tag>
              </template>
              <template v-if="column.key === 'actions'">
                <Space>
                  <Button size="small" @click="openCategory(record)">
                    编辑
                  </Button>
                  <Popconfirm
                    title="归档该分类？已使用该分类的练习包不会被删除。"
                    @confirm="removeCategory(record.id)"
                  >
                    <Button danger size="small">归档</Button>
                  </Popconfirm>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>
      </Tabs>
    </Card>

    <Modal
      v-model:open="packageOpen"
      :title="packageEditingId ? '编辑练习包' : '新建练习包'"
      ok-text="保存"
      width="760px"
      @ok="savePackage"
    >
      <div class="grid gap-3">
        <Input v-model:value="packageForm.title" placeholder="练习包名称" />
        <Input.TextArea
          v-model:value="packageForm.description"
          :rows="3"
          placeholder="练习包简介"
        />
        <div class="grid grid-cols-2 gap-3">
          <Select
            v-model:value="packageForm.tenantId"
            :options="
              organizations.map((item) => ({
                label: item.name,
                value: item.id,
              }))
            "
            placeholder="目标机构"
          />
          <Select
            v-model:value="packageForm.subject"
            :options="
              meta.subjects.map((item) => ({ label: item, value: item }))
            "
            mode="tags"
            placeholder="科目"
          />
          <Select
            v-model:value="packageForm.examCategory"
            :options="
              meta.examCategories.map((item) => ({ label: item, value: item }))
            "
            mode="tags"
            placeholder="考试/比赛"
          />
          <InputNumber
            v-model:value="packageForm.year"
            :max="2100"
            :min="2000"
            class="w-full"
            placeholder="年份"
          />
        </div>
        <Select
          v-model:value="packageForm.levels"
          :options="meta.levels.map((item) => ({ label: item, value: item }))"
          mode="tags"
          placeholder="级别，可多选或直接输入"
        />
        <Select
          v-model:value="packageForm.categoryIds"
          :options="
            flatCategories.map((item) => ({
              label: item.path,
              value: item.id,
            }))
          "
          mode="multiple"
          placeholder="知识分类"
        />
        <Input
          v-model:value="packageForm.coverUrl"
          placeholder="封面地址（可选）"
        />
      </div>
    </Modal>

    <Modal
      v-model:open="workbookOpen"
      :title="`练习册 · ${workbookPackage?.title ?? ''}`"
      :footer="null"
      width="760px"
    >
      <div class="mb-4 flex gap-2">
        <Input
          v-model:value="workbookNewTitle"
          placeholder="新练习册名称"
          @press-enter="createWorkbook"
        />
        <Button type="primary" @click="createWorkbook">创建</Button>
      </div>
      <div v-if="workbookPackage?.workbooks.length" class="grid gap-2">
        <div
          v-for="item in workbookPackage.workbooks"
          :key="item.id"
          class="flex items-center justify-between rounded-lg border p-3"
        >
          <div>
            <div class="font-medium">{{ item.title }}</div>
            <div class="text-xs text-gray-500">
              {{ item.questionCount }} 道题 ·
              {{ item.status === 'PUBLISHED' ? '已发布' : '草稿' }}
            </div>
          </div>
          <Space>
            <Button size="small" @click="openWorkbook(item.id)">选题</Button>
            <Button size="small" @click="toggleWorkbook(item)">
              {{ item.status === 'PUBLISHED' ? '撤回' : '发布' }}
            </Button>
            <Popconfirm
              title="归档该练习册？"
              @confirm="removeWorkbook(item.id)"
            >
              <Button danger size="small">归档</Button>
            </Popconfirm>
          </Space>
        </div>
      </div>
      <Empty v-else description="还没有练习册" />
    </Modal>

    <Modal
      v-model:open="workbookEditorOpen"
      :title="workbook?.title ?? '练习册'"
      ok-text="保存"
      width="800px"
      @ok="saveWorkbook"
    >
      <div v-if="workbookLoading" class="py-10 text-center">正在载入…</div>
      <div v-else class="grid gap-3">
        <Input v-model:value="workbookForm.title" placeholder="练习册名称" />
        <Input.TextArea
          v-model:value="workbookForm.description"
          :rows="3"
          placeholder="练习册简介"
        />
        <Select
          v-model:value="selectedQuestionIds"
          :options="
            questions.map((item) => ({
              label: `${item.title} · ${item.knowledgePoint || item.type}`,
              value: item.id,
            }))
          "
          mode="multiple"
          placeholder="选择题目，顺序以选中顺序为准"
        />
        <div class="text-xs text-gray-500">
          已选择 {{ selectedQuestionIds.length }} 道题
        </div>
      </div>
    </Modal>

    <Modal
      v-model:open="questionOpen"
      :title="questionEditingId ? '编辑题目' : '新建题目'"
      ok-text="保存"
      width="780px"
      @ok="saveQuestion"
    >
      <div class="grid gap-3">
        <Select
          v-if="!questionEditingId"
          v-model:value="questionForm.tenantId"
          :options="
            organizations.map((item) => ({
              label: item.name,
              value: item.id,
            }))
          "
          placeholder="目标机构"
        />
        <div class="grid grid-cols-3 gap-3">
          <Select
            v-model:value="questionForm.type"
            :options="
              [
                ['SINGLE', '单选题'],
                ['MULTIPLE', '多选题'],
                ['JUDGE', '判断题'],
                ['FILL', '填空题'],
                ['PROGRAMMING', '编程题'],
              ].map(([value, label]) => ({ value, label }))
            "
          />
          <Input v-model:value="questionForm.knowledgePoint" placeholder="知识点" />
          <Select
            v-model:value="questionForm.difficulty"
            :options="
              [
                ['EASY', '简单'],
                ['MEDIUM', '中等'],
                ['HARD', '困难'],
              ].map(([value, label]) => ({ value, label }))
            "
          />
        </div>
        <Input v-model:value="questionForm.title" placeholder="题目标题" />
        <Input.TextArea
          v-model:value="questionForm.content"
          :rows="4"
          placeholder="题干"
        />
        <Input.TextArea
          v-if="['SINGLE', 'MULTIPLE', 'JUDGE'].includes(questionForm.type)"
          v-model:value="questionForm.options"
          :rows="4"
          placeholder="选项，每行一个"
        />
        <Input
          v-if="questionForm.type !== 'PROGRAMMING'"
          v-model:value="questionForm.answer"
          placeholder="答案；多选逗号分隔，判断填 true/false"
        />
        <Select
          v-if="questionForm.type === 'PROGRAMMING'"
          v-model:value="questionForm.editorKind"
          :options="
            [
              ['scratch', 'Scratch'],
              ['python', 'Python'],
              ['cpp', 'C++'],
            ].map(([value, label]) => ({ value, label }))
          "
          placeholder="编程环境"
        />
        <InputNumber
          v-model:value="questionForm.points"
          :min="1"
          class="w-full"
          placeholder="分值"
        />
        <Input.TextArea
          v-model:value="questionForm.explanation"
          :rows="3"
          placeholder="答案解析"
        />
      </div>
    </Modal>

    <Modal
      v-model:open="categoryOpen"
      :title="categoryEditingId ? '编辑分类' : '新建分类'"
      ok-text="保存"
      @ok="saveCategory"
    >
      <div class="grid gap-3">
        <Input v-model:value="categoryForm.name" placeholder="分类名称" />
        <Select
          v-model:value="categoryForm.parentId"
          allow-clear
          :options="
            flatCategories
              .filter((item) => item.id !== categoryEditingId)
              .map((item) => ({ label: item.path, value: item.id }))
          "
          placeholder="父分类（可选）"
        />
        <InputNumber
          v-model:value="categoryForm.sortOrder"
          class="w-full"
          placeholder="排序"
        />
      </div>
    </Modal>
  </div>
</template>
