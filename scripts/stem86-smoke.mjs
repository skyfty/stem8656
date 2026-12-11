const base = process.env.API_BASE ?? 'http://127.0.0.1:3000/api/v1';

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code) {
    throw new Error(`${path}: ${response.status} ${body.error ?? body.message ?? ''}`);
  }
  return body.data;
}

async function login(phone, admin = false) {
  return request(admin ? '/auth/admin/login' : '/auth/sms/login', {
    body: JSON.stringify(
      admin
        ? { password: '123456', username: phone }
        : { code: '123456', phone },
    ),
    method: 'POST',
  });
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

const results = [];
function pass(name) {
  results.push(name);
  console.log(`PASS ${name}`);
}

const health = await request('/health');
if (health.status !== 'ok') throw new Error('health endpoint failed');
pass('health');

const teacher = await login('13800000001');
const student = await login('13800000002');
const admin = await login('13800000000', true);
const teacherHeaders = auth(teacher.accessToken);
const studentHeaders = auth(student.accessToken);
const adminHeaders = auth(admin.accessToken);
pass('teacher, student and admin login');

const teacherDashboard = await request('/teacher/dashboard', {
  headers: teacherHeaders,
});
if (teacherDashboard.courses < 2) throw new Error('teacher course count mismatch');
pass('teacher dashboard');

const studentCourses = await request('/student/courses', {
  headers: studentHeaders,
});
if (studentCourses.length < 2) throw new Error('student course count mismatch');
pass('student course catalog');

const joinedClass = await request('/student/classes/join', {
  body: JSON.stringify({ inviteCode: 'STEM86-DEMO' }),
  headers: studentHeaders,
  method: 'POST',
});
if (!joinedClass.classId) throw new Error('class invitation join failed');
pass('student joins class by invitation code');

const adminStats = await request('/admin/stats', { headers: adminHeaders });
if (adminStats.users < 3) throw new Error('admin stats mismatch');
pass('admin statistics');

let denied = false;
try {
  await request('/admin/stats', { headers: teacherHeaders });
} catch {
  denied = true;
}
if (!denied) throw new Error('teacher unexpectedly accessed admin API');
pass('admin role guard');

const session = await request('/editor-sessions', {
  body: JSON.stringify({ kind: 'python' }),
  headers: teacherHeaders,
  method: 'POST',
});
if (
  !session.ticket ||
  !session.launchUrl.includes('5182') ||
  !session.launchUrl.includes('locale=zh-cn')
) {
  throw new Error('editor session launch failed');
}
const exchanged = await request('/editor-sessions/exchange', {
  body: JSON.stringify({ ticket: session.ticket }),
  method: 'POST',
});
if (exchanged.kind !== 'python' || !exchanged.accessToken) {
  throw new Error('editor session exchange failed');
}
let replayRejected = false;
try {
  await request('/editor-sessions/exchange', {
    body: JSON.stringify({ ticket: session.ticket }),
    method: 'POST',
  });
} catch {
  replayRejected = true;
}
if (!replayRejected) throw new Error('editor session ticket replay was accepted');
pass('one-time editor session exchange');

const suffix = Date.now().toString(36);
const course = await request('/teacher/courses', {
  body: JSON.stringify({
    content: '<p>Smoke test lesson</p>',
    description: 'Created by automated smoke test',
    subject: 'Python',
    title: `Smoke Course ${suffix}`,
  }),
  headers: teacherHeaders,
  method: 'POST',
});
await request(`/teacher/courses/${course.id}/publish`, {
  body: JSON.stringify({ published: true }),
  headers: teacherHeaders,
  method: 'PATCH',
});
pass('teacher course create and publish');

const question = await request('/teacher/question-bank', {
  body: JSON.stringify({
    answer: 'A',
    content: 'Smoke test question',
    explanation: 'A is correct',
    options: ['Correct', 'Wrong'],
    subject: 'Python',
    title: `Smoke Question ${suffix}`,
    type: 'SINGLE',
  }),
  headers: teacherHeaders,
  method: 'POST',
});
const exam = await request('/teacher/exams', {
  body: JSON.stringify({
    allowAnswerRelease: true,
    attempts: 99,
    durationMinutes: 10,
    mode: 'MOCK',
    questionIds: [question.id],
    title: `Smoke Exam ${suffix}`,
  }),
  headers: teacherHeaders,
  method: 'POST',
});
await request(`/teacher/exams/${exam.id}/publish`, {
  body: '{}',
  headers: teacherHeaders,
  method: 'PATCH',
});
pass('teacher question and exam create');

const attempt = await request(`/student/exams/${exam.id}/start`, {
  body: '{}',
  headers: studentHeaders,
  method: 'POST',
});
if (attempt.questions.length !== 1 || 'answer' in attempt.questions[0]) {
  throw new Error('student exam payload leaked answers or missed questions');
}
await request(`/student/attempts/${attempt.id}/answers`, {
  body: JSON.stringify({ answers: { [question.id]: 'A' } }),
  headers: studentHeaders,
  method: 'PUT',
});
const submitted = await request(`/student/attempts/${attempt.id}/submit`, {
  body: '{}',
  headers: studentHeaders,
  method: 'POST',
});
if (submitted.score !== 100) throw new Error('automatic exam scoring failed');
pass('student timed attempt and scoring');

const project = await request('/projects', {
  body: JSON.stringify({
    content: { code: 'print(1)' },
    kind: 'python',
    name: `Smoke Project ${suffix}`,
  }),
  headers: studentHeaders,
  method: 'POST',
});
const updatedProject = await request(`/projects/${project.id}`, {
  body: JSON.stringify({
    content: { code: 'print(2)' },
    name: project.name,
    revision: project.revision,
  }),
  headers: studentHeaders,
  method: 'PUT',
});
if (updatedProject.revision !== project.revision + 1) {
  throw new Error('project revision was not incremented');
}
pass('project save and optimistic revision');

const logs = await request('/admin/audit-logs', { headers: adminHeaders });
if (!logs.some((item) => item.action === 'exam.create')) {
  throw new Error('audit log missing exam create');
}
pass('audit logging');

console.log(`\n${results.length} smoke checks passed.`);
