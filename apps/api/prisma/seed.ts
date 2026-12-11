import 'dotenv/config';

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    create: {
      name: '平台管理员',
      phone: '13800000000',
      platformRole: 'ADMIN',
    },
    update: { name: '平台管理员', platformRole: 'ADMIN', status: 'ACTIVE' },
    where: { phone: '13800000000' },
  });

  const teacher = await prisma.user.upsert({
    create: { name: '演示教师', phone: '13800000001' },
    update: { name: '演示教师', status: 'ACTIVE' },
    where: { phone: '13800000001' },
  });

  const student = await prisma.user.upsert({
    create: { name: '演示学员', phone: '13800000002' },
    update: { name: '演示学员', status: 'ACTIVE' },
    where: { phone: '13800000002' },
  });

  const organization = await prisma.organization.upsert({
    create: {
      name: '演示编程学校',
      slug: 'demo-school',
    },
    update: { name: '演示编程学校', status: 'ACTIVE' },
    where: { slug: 'demo-school' },
  });

  await prisma.membership.upsert({
    create: {
      role: 'ORG_OWNER',
      tenantId: organization.id,
      userId: teacher.id,
    },
    update: { status: 'ACTIVE' },
    where: {
      tenantId_userId_role: {
        role: 'ORG_OWNER',
        tenantId: organization.id,
        userId: teacher.id,
      },
    },
  });

  await prisma.membership.upsert({
    create: {
      role: 'STUDENT',
      tenantId: organization.id,
      userId: student.id,
    },
    update: { status: 'ACTIVE' },
    where: {
      tenantId_userId_role: {
        role: 'STUDENT',
        tenantId: organization.id,
        userId: student.id,
      },
    },
  });

  const classGroup = await prisma.classGroup.upsert({
    create: {
      id: 'demo-class',
      inviteCode: 'STEM86-DEMO',
      name: 'Python 2026 春季班',
      teacherId: teacher.id,
      tenantId: organization.id,
    },
    update: { name: 'Python 2026 春季班', status: 'ACTIVE' },
    where: { inviteCode: 'STEM86-DEMO' },
  });

  await prisma.classMember.upsert({
    create: {
      classId: classGroup.id,
      studentId: student.id,
      tenantId: organization.id,
    },
    update: { status: 'ACTIVE' },
    where: {
      classId_studentId: {
        classId: classGroup.id,
        studentId: student.id,
      },
    },
  });

  const pythonCourse = await prisma.course.upsert({
    create: {
      authorId: teacher.id,
      description: '从基础语法到循环与函数的 Python 演示课程。',
      id: 'demo-python-course',
      publishedAt: new Date(),
      status: 'PUBLISHED',
      subject: 'Python',
      tenantId: organization.id,
      title: 'Python 编程入门',
      visibility: 'ORG',
    },
    update: {
      publishedAt: new Date(),
      status: 'PUBLISHED',
      tenantId: organization.id,
      title: 'Python 编程入门',
    },
    where: { id: 'demo-python-course' },
  });

  const pythonModule = await prisma.courseModule.upsert({
    create: {
      courseId: pythonCourse.id,
      id: 'demo-python-module',
      sortOrder: 0,
      tenantId: organization.id,
      title: 'Python 基础',
    },
    update: {},
    where: { id: 'demo-python-module' },
  });

  for (const lesson of [
    {
      content: '<h2>认识 Python</h2><p>使用 print 输出第一行文字。</p><pre>print("Hello Python")</pre>',
      id: 'demo-python-lesson-1',
      sortOrder: 0,
      title: '第 1 课：第一条 Python 程序',
    },
    {
      content: '<h2>循环</h2><p>for 循环可以重复执行代码。</p><pre>for i in range(5):\n    print(i)</pre>',
      id: 'demo-python-lesson-2',
      sortOrder: 1,
      title: '第 2 课：循环结构',
    },
  ]) {
    await prisma.courseLesson.upsert({
      create: {
        ...lesson,
        moduleId: pythonModule.id,
        resourceType: 'RICH_TEXT',
        tenantId: organization.id,
      },
      update: {
        content: lesson.content,
        title: lesson.title,
      },
      where: { id: lesson.id },
    });
  }

  const scratchCourse = await prisma.course.upsert({
    create: {
      authorId: teacher.id,
      description: '用积木完成动画、游戏和互动作品。',
      id: 'demo-scratch-course',
      publishedAt: new Date(),
      status: 'PUBLISHED',
      subject: 'Scratch',
      tenantId: organization.id,
      title: 'Scratch 创意编程',
      visibility: 'ORG',
    },
    update: {
      publishedAt: new Date(),
      status: 'PUBLISHED',
      tenantId: organization.id,
      title: 'Scratch 创意编程',
    },
    where: { id: 'demo-scratch-course' },
  });

  const scratchModule = await prisma.courseModule.upsert({
    create: {
      courseId: scratchCourse.id,
      id: 'demo-scratch-module',
      sortOrder: 0,
      tenantId: organization.id,
      title: 'Scratch 基础',
    },
    update: {},
    where: { id: 'demo-scratch-module' },
  });

  await prisma.courseLesson.upsert({
    create: {
      content: '<h2>角色与舞台</h2><p>认识角色、舞台和积木脚本，然后打开编程环境完成第一个动画。</p>',
      id: 'demo-scratch-lesson-1',
      moduleId: scratchModule.id,
      resourceType: 'RICH_TEXT',
      sortOrder: 0,
      tenantId: organization.id,
      title: '第 1 课：角色与舞台',
    },
    update: {},
    where: { id: 'demo-scratch-lesson-1' },
  });

  const questions = [
    {
      answer: 'B',
      content: 'Python 中用于输出内容的内置函数是？',
      explanation: 'print() 将内容输出到控制台。',
      id: 'demo-question-single',
      options: ['input()', 'print()', 'len()', 'range()'],
      subject: 'Python',
      title: 'Python 输出函数',
      type: 'SINGLE',
    },
    {
      answer: true,
      content: 'for 循环可以用于重复执行一段程序。',
      explanation: 'for 是常见的循环结构。',
      id: 'demo-question-judge',
      options: ['正确', '错误'],
      subject: 'Python',
      title: '循环结构判断题',
      type: 'JUDGE',
    },
    {
      answer: '5',
      content: 'range(1, 6) 会依次产生多少个整数？',
      explanation: 'range 不包含结束值，因此产生 1 到 5，共 5 个整数。',
      id: 'demo-question-fill',
      options: [],
      subject: 'Python',
      title: 'range 区间填空',
      type: 'FILL',
    },
    {
      answer: null,
      content: '编写程序输出 1 到 10 的整数，每行一个。',
      explanation: '使用循环或逐行输出均可。',
      id: 'demo-question-programming',
      options: [],
      subject: 'Python',
      title: '循环输出编程题',
      type: 'PROGRAMMING',
    },
  ];

  for (const question of questions) {
    await prisma.question.upsert({
      create: {
        answer: JSON.stringify(question.answer),
        authorId: teacher.id,
        content: question.content,
        explanation: question.explanation,
        id: question.id,
        options: JSON.stringify(question.options),
        subject: question.subject,
        tenantId: organization.id,
        title: question.title,
        type: question.type,
      },
      update: {
        answer: JSON.stringify(question.answer),
        content: question.content,
        explanation: question.explanation,
        options: JSON.stringify(question.options),
        title: question.title,
      },
      where: { id: question.id },
    });
  }

  const snapshot = [
    {
      answer: 'B',
      content: 'Python 中用于输出内容的内置函数是？',
      explanation: 'print() 将内容输出到控制台。',
      id: 'demo-question-single',
      options: ['input()', 'print()', 'len()', 'range()'],
      title: 'Python 输出函数',
      type: 'SINGLE',
    },
    {
      answer: true,
      content: 'for 循环可以用于重复执行一段程序。',
      explanation: 'for 是常见的循环结构。',
      id: 'demo-question-judge',
      options: ['正确', '错误'],
      title: '循环结构判断题',
      type: 'JUDGE',
    },
    {
      answer: '5',
      content: 'range(1, 6) 会依次产生多少个整数？',
      explanation: 'range 不包含结束值，因此产生 1 到 5，共 5 个整数。',
      id: 'demo-question-fill',
      options: [],
      title: 'range 区间填空',
      type: 'FILL',
    },
    {
      answer: null,
      content: '编写程序输出 1 到 10 的整数，每行一个。',
      explanation: '编程题由教师或 Judge0 根据实际提交评分。',
      id: 'demo-question-programming',
      options: [],
      title: '循环输出编程题',
      type: 'PROGRAMMING',
    },
  ];

  await prisma.exam.upsert({
    create: {
      allowAnswerRelease: true,
      authorId: teacher.id,
      attempts: 99,
      durationMinutes: 45,
      id: 'demo-mock-exam',
      instructions: '演示模拟考试，提交后可查看答案解析。',
      kind: 'LEVEL',
      mode: 'MOCK',
      publishedAt: new Date(),
      questionCount: snapshot.length,
      questionSnapshot: JSON.stringify(snapshot),
      status: 'PUBLISHED',
      tenantId: organization.id,
      title: 'Python 等级考试模拟',
    },
    update: {
      attempts: 99,
      publishedAt: new Date(),
      questionCount: snapshot.length,
      questionSnapshot: JSON.stringify(snapshot),
      status: 'PUBLISHED',
    },
    where: { id: 'demo-mock-exam' },
  });

  await prisma.exam.upsert({
    create: {
      allowAnswerRelease: false,
      authorId: teacher.id,
      attempts: 1,
      closeAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      durationMinutes: 30,
      id: 'demo-timed-exam',
      instructions: '请独立完成，截止后自动提交。',
      kind: 'CUSTOM',
      mode: 'TIMED',
      openAt: new Date(Date.now() - 60 * 60 * 1000),
      publishedAt: new Date(),
      questionCount: snapshot.length,
      questionSnapshot: JSON.stringify(snapshot),
      status: 'PUBLISHED',
      tenantId: organization.id,
      title: 'Python 基础阶段测验',
    },
    update: {
      attempts: 1,
      closeAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      publishedAt: new Date(),
      questionCount: snapshot.length,
      questionSnapshot: JSON.stringify(snapshot),
      status: 'PUBLISHED',
    },
    where: { id: 'demo-timed-exam' },
  });

  await prisma.auditLog.create({
    data: {
      action: 'seed.initialize',
      actorId: admin.id,
      detail: JSON.stringify({ source: 'demo' }),
      targetId: organization.id,
      targetType: 'Organization',
      tenantId: organization.id,
    },
  });

  await prisma.systemSetting.upsert({
    create: {
      key: 'platformName',
      value: '编程教学平台',
    },
    update: { value: '编程教学平台' },
    where: { key: 'platformName' },
  });

  console.log('Seed completed.');
  console.log('Admin: 13800000000, teacher: 13800000001, student: 13800000002, code: 123456');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
