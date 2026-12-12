const base = process.env.API_BASE ?? 'http://127.0.0.1:3000/api/v1';

async function request(path, options = {}, token) {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${base}${path}`, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code) {
    throw new Error(
      `${path}: ${response.status} ${body.error ?? body.message ?? ''}`,
    );
  }
  return body.data ?? body;
}

async function login(phone) {
  return request('/auth/sms/login', {
    body: JSON.stringify({ code: '123456', phone }),
    method: 'POST',
  });
}

function pass(name) {
  console.log(`PASS ${name}`);
}

const teacher = await login('13800000001');
const student = await login('13800000002');
const teacherToken = teacher.accessToken;
const studentToken = student.accessToken;
const suffix = Date.now().toString(36);

const catalog = await request('/teacher/coursewares?pageSize=5', {}, teacherToken);
if (!catalog.items.length) throw new Error('teacher catalog is empty');
pass('teacher catalog');

const created = await request(
  '/teacher/coursewares',
  {
    body: JSON.stringify({
      description: 'Courseware smoke test',
      examCategory: '等级考试',
      subject: 'Python',
      title: `Smoke Courseware ${suffix}`,
      visibility: 'ORG',
    }),
    method: 'POST',
  },
  teacherToken,
);
const detail = await request(
  `/teacher/coursewares/${created.id}`,
  {},
  teacherToken,
);
if (detail.sections.length !== 1) throw new Error('default section missing');
pass('courseware creation and default section');

const pngBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
for (const [path, label] of [
  [`/teacher/coursewares/${created.id}/cover`, 'cover'],
  [`/teacher/coursewares/${created.id}/slides`, 'slide'],
]) {
  const imageBody = new FormData();
  imageBody.append(
    'file',
    new Blob([pngBytes], { type: 'image/png' }),
    `${label}.png`,
  );
  const image = await request(
    path,
    { body: imageBody, method: 'POST' },
    teacherToken,
  );
  const imageResponse = await fetch(new URL(image.url, base).toString());
  if (imageResponse.status !== 200) {
    throw new Error(`${label} signed URL failed`);
  }
}
pass('cover and introduction slide upload');

const course = await request(
  `/teacher/sections/${detail.sections[0].id}/courses`,
  {
    body: JSON.stringify({
      description: 'Smoke lesson',
      title: `Smoke Course ${suffix}`,
    }),
    method: 'POST',
  },
  teacherToken,
);
const link = await request(
  `/teacher/courses/${course.id}/resources/link`,
  {
    body: JSON.stringify({
      kind: 'LINK',
      title: 'Smoke link',
      url: 'https://example.com/course',
    }),
    method: 'POST',
  },
  teacherToken,
);
pass('course and external resource');

const uploadBody = new FormData();
uploadBody.append(
  'file',
  new Blob(['courseware range test'], { type: 'text/plain' }),
  'range-test.txt',
);
const upload = await request(
  `/teacher/courses/${course.id}/resources/upload`,
  { body: uploadBody, method: 'POST' },
  teacherToken,
);
if (upload.kind !== 'DOCUMENT') throw new Error('upload type mismatch');
pass('streamed multipart resource upload');

await request(
  `/teacher/courses/${course.id}/authorizations`,
  {
    body: JSON.stringify({ studentIds: [student.user.id] }),
    method: 'PUT',
  },
  teacherToken,
);
await request(
  `/teacher/coursewares/${created.id}/visibility`,
  {
    body: JSON.stringify({ published: true, visibility: 'ORG' }),
    method: 'PATCH',
  },
  teacherToken,
);
await request(
  `/teacher/coursewares/${created.id}/favorite`,
  { body: JSON.stringify({ favorite: true }), method: 'PUT' },
  teacherToken,
);
const studentDetail = await request(
  `/student/coursewares/${created.id}`,
  {},
  studentToken,
);
if (studentDetail.sections[0].courses[0].id !== course.id) {
  throw new Error('authorized student could not see course');
}
await request(
  `/student/coursewares/${created.id}/favorite`,
  { body: JSON.stringify({ favorite: true }), method: 'PUT' },
  studentToken,
);
pass('course grant and teacher/student favorites');

const access = await request(
  `/course-resources/${upload.id}/access-url`,
  { method: 'POST' },
  studentToken,
);
const signedFileId = new URL(access.url, base).pathname.split('/').pop();
const genericFileResponse = await fetch(`${base}/files/${signedFileId}`, {
  headers: { Authorization: `Bearer ${teacherToken}` },
});
if (genericFileResponse.status !== 403) {
  throw new Error('courseware file bypassed signed access policy');
}
const ranged = await fetch(new URL(access.url, base).toString(), {
  headers: { Range: 'bytes=0-7' },
});
if (ranged.status !== 206 || (await ranged.text()) !== 'coursewa') {
  throw new Error('signed range access failed');
}
pass('signed resource URL and byte range');

await request(
  `/teacher/courses/${course.id}/authorizations`,
  {
    body: JSON.stringify({ studentIds: [] }),
    method: 'PUT',
  },
  teacherToken,
);
let revoked = false;
try {
  await request(`/student/coursewares/${created.id}`, {}, studentToken);
} catch {
  revoked = true;
}
if (!revoked) throw new Error('revoked grant remained visible');
pass('grant revocation hides course');

await request(
  `/teacher/coursewares/${created.id}/visibility`,
  {
    body: JSON.stringify({ published: true, visibility: 'PLATFORM' }),
    method: 'PATCH',
  },
  teacherToken,
);
const publicView = await request(
  `/student/coursewares/${created.id}`,
  {},
  studentToken,
);
if (!publicView.sections[0].courses.length) {
  throw new Error('public courseware hid courses');
}
pass('platform public visibility');

await request(
  `/teacher/resources/${link.id}`,
  {
    body: JSON.stringify({ title: 'Smoke link updated' }),
    method: 'PATCH',
  },
  teacherToken,
);
await request(
  `/teacher/coursewares/${created.id}`,
  { method: 'DELETE' },
  teacherToken,
);
pass('resource update and courseware soft delete');

console.log('\nCourseware smoke checks passed.');
