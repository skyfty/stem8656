import assert from 'node:assert/strict';

const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3000/api/v1';

async function request(path, options = {}, token) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  return {
    body: body.data ?? body,
    status: response.status,
  };
}

async function post(path, body, token) {
  return request(
    path,
    {
      body: JSON.stringify(body ?? {}),
      method: 'POST',
    },
    token,
  );
}

async function patch(path, body, token) {
  return request(
    path,
    {
      body: JSON.stringify(body ?? {}),
      method: 'PATCH',
    },
    token,
  );
}

async function put(path, body, token) {
  return request(
    path,
    {
      body: JSON.stringify(body ?? {}),
      method: 'PUT',
    },
    token,
  );
}

async function login(phone) {
  const result = await post('/auth/sms/login', {
    code: '123456',
    phone,
  });
  assert.equal(result.status, 201);
  return result.body.accessToken;
}

const teacherToken = await login('13800000001');
const studentToken = await login('13800000002');
const adminToken = await login('13800000000');
const suffix = Date.now().toString(36);

const meta = await request('/teacher/question-bank/meta', {}, teacherToken);
assert.equal(meta.status, 200);
assert.ok(meta.body.categories.length >= 4);
assert.ok(meta.body.subjects.includes('Python'));

const filtered = await request(
  '/teacher/question-bank/packages?subject=Python&levels=%E5%88%9D%E7%BA%A7&categoryIds=cat-loop&pageSize=60',
  {},
  teacherToken,
);
assert.equal(filtered.status, 200);
assert.ok(filtered.body.items.length >= 1);
assert.ok(
  filtered.body.items.every(
    (item) => item.subject === 'Python' && item.levels.includes('初级'),
  ),
);

const studentBefore = await request(
  '/student/question-bank/packages?pageSize=60',
  {},
  studentToken,
);
assert.equal(studentBefore.status, 200);
assert.equal(studentBefore.body.total, 3);
assert.ok(
  studentBefore.body.items.every((item) => item.status === 'PUBLISHED'),
);

const safeWorkbook = await request(
  '/student/question-bank/workbooks/demo-workbook-python-core',
  {},
  studentToken,
);
assert.equal(safeWorkbook.status, 200);
assert.ok(safeWorkbook.body.items.length >= 4);
for (const question of safeWorkbook.body.items) {
  assert.equal('answer' in question, false);
  assert.equal('explanation' in question, false);
}

const forbidden = await request(
  '/teacher/question-bank/packages',
  {},
  studentToken,
);
assert.equal(forbidden.status, 403);

const title = `题库集成测试-${suffix}`;
const createdPackage = await post(
  '/teacher/question-bank/packages',
  {
    categoryIds: ['cat-loop'],
    description: '自动化题库层级验证',
    examCategory: 'STEMA考试',
    levels: ['初级'],
    subject: 'Python',
    title,
    year: 2026,
  },
  teacherToken,
);
assert.equal(createdPackage.status, 201);
assert.equal(createdPackage.body.status, 'DRAFT');
assert.equal(createdPackage.body.canEdit, true);

const createdQuestion = await post(
  '/teacher/question-bank/questions',
  {
    answer: 'A',
    content: `自动化题目标题 ${suffix}`,
    difficulty: 'EASY',
    explanation: '服务端判分',
    knowledgePoint: '自动化',
    options: ['正确选项', '错误选项'],
    points: 10,
    status: 'PUBLISHED',
    title: `自动化题目-${suffix}`,
    type: 'SINGLE',
  },
  teacherToken,
);
assert.equal(createdQuestion.status, 201);

const createdWorkbook = await post(
  `/teacher/question-bank/packages/${createdPackage.body.id}/workbooks`,
  { title: `自动化练习册-${suffix}` },
  teacherToken,
);
assert.equal(createdWorkbook.status, 201);

const setItems = await put(
  `/teacher/question-bank/workbooks/${createdWorkbook.body.id}/questions`,
  { questionIds: [createdQuestion.body.id] },
  teacherToken,
);
assert.equal(setItems.status, 200);
assert.equal(setItems.body.count, 1);

const publishedWorkbook = await patch(
  `/teacher/question-bank/workbooks/${createdWorkbook.body.id}`,
  { status: 'PUBLISHED' },
  teacherToken,
);
assert.equal(publishedWorkbook.status, 200);
assert.equal(publishedWorkbook.body.status, 'PUBLISHED');

const publishedPackage = await patch(
  `/teacher/question-bank/packages/${createdPackage.body.id}`,
  { status: 'PUBLISHED' },
  teacherToken,
);
assert.equal(publishedPackage.status, 200);
assert.equal(publishedPackage.body.status, 'PUBLISHED');

const students = await request('/teacher/students', {}, teacherToken);
const studentId = students.body[0]?.id;
assert.ok(studentId);
const grant = await post(
  '/teacher/question-bank/grants',
  {
    allowExplanation: false,
    packageId: createdPackage.body.id,
    targetIds: [studentId],
    targetType: 'STUDENT',
  },
  teacherToken,
);
assert.equal(grant.status, 201);
assert.equal(grant.body.count, 1);

const studentAfter = await request(
  '/student/question-bank/packages?pageSize=60',
  {},
  studentToken,
);
assert.ok(
  studentAfter.body.items.some((item) => item.id === createdPackage.body.id),
);

const attempt = await post(
  `/student/question-bank/workbooks/${createdWorkbook.body.id}/attempts`,
  { fresh: true },
  studentToken,
);
assert.equal(attempt.status, 201);
assert.equal(attempt.body.questions.length, 1);
assert.equal('answer' in attempt.body.questions[0], false);

const answer = await post(
  `/student/question-bank/attempts/${attempt.body.id}/answers`,
  {
    answer: 'A',
    questionId: createdQuestion.body.id,
  },
  studentToken,
);
assert.equal(answer.status, 201);
assert.equal(answer.body.correct, true);
assert.equal(answer.body.explanationAvailable, false);
assert.equal(answer.body.explanation, '');
assert.equal(answer.body.attempt.status, 'COMPLETED');
assert.equal(answer.body.attempt.score, 100);

const programmingAttempt = await post(
  '/student/question-bank/workbooks/demo-workbook-python-function/attempts',
  { fresh: true },
  studentToken,
);
assert.equal(programmingAttempt.status, 201);
const programmingQuestion = programmingAttempt.body.questions.find(
  (item) => item.type === 'PROGRAMMING',
);
assert.ok(programmingQuestion);

const project = await post(
  '/projects',
  {
    content: {
      activeMode: 'code',
      sourceCode: 'print(1)',
      workspace: {},
    },
    kind: 'python',
    name: `题库编程题-${suffix}`,
    practiceAttemptId: programmingAttempt.body.id,
    practiceQuestionId: programmingQuestion.id,
  },
  studentToken,
);
assert.equal(project.status, 201);

const programmingSubmission = await post(
  `/student/question-bank/attempts/${programmingAttempt.body.id}/programming/${programmingQuestion.id}`,
  {},
  studentToken,
);
assert.equal(programmingSubmission.status, 201);
assert.ok(programmingSubmission.body.submissionId);

const grading = await request('/teacher/grading', {}, teacherToken);
const practicalRow = grading.body.find(
  (item) => item.id === programmingSubmission.body.submissionId,
);
assert.ok(practicalRow);
assert.equal(practicalRow.status, 'PENDING');

const graded = await patch(
  `/teacher/grading/${practicalRow.id}`,
  { comment: '自动化人工判分', score: 8 },
  teacherToken,
);
assert.equal(graded.status, 200);

const gradedAttempt = await request(
  `/student/question-bank/attempts/${programmingAttempt.body.id}`,
  {},
  studentToken,
);
const gradedAnswer = gradedAttempt.body.answers.find(
  (item) => item.questionId === programmingQuestion.id,
);
assert.equal(gradedAnswer.pointsEarned, 8);

const adminPackages = await request(
  `/admin/question-bank/packages?keyword=${encodeURIComponent(title)}&pageSize=20`,
  {},
  adminToken,
);
assert.equal(adminPackages.status, 200);
assert.equal(adminPackages.body.total, 1);

const adminUpdate = await patch(
  `/admin/question-bank/packages/${createdPackage.body.id}`,
  { description: '管理员跨机构编辑验证' },
  adminToken,
);
assert.equal(adminUpdate.status, 200);
assert.equal(adminUpdate.body.description, '管理员跨机构编辑验证');

await request(
  `/admin/question-bank/packages/${createdPackage.body.id}`,
  { method: 'DELETE' },
  adminToken,
);
await request(
  `/admin/question-bank/questions/${createdQuestion.body.id}`,
  { method: 'DELETE' },
  adminToken,
);

console.log(
  JSON.stringify(
    {
      answerProtection: 'passed',
      authorization: 'passed',
      categoryFilter: 'passed',
      crossTenantAdminEdit: 'passed',
      practiceCompletion: 'passed',
      programmingGrading: 'passed',
      publicationWorkflow: 'passed',
      roleIsolation: 'passed',
      suffix,
    },
    null,
    2,
  ),
);
