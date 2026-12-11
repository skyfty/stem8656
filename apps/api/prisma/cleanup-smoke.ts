import 'dotenv/config';

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const courses = await prisma.course.findMany({
    where: { title: { startsWith: 'Smoke Course ' } },
  });
  const courseIds = courses.map((item) => item.id);
  const modules = await prisma.courseModule.findMany({
    where: { courseId: { in: courseIds } },
  });
  await prisma.courseLesson.deleteMany({
    where: { moduleId: { in: modules.map((item) => item.id) } },
  });
  await prisma.courseModule.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });

  const questions = await prisma.question.findMany({
    where: { title: { startsWith: 'Smoke Question ' } },
  });
  await prisma.question.deleteMany({
    where: { id: { in: questions.map((item) => item.id) } },
  });

  const exams = await prisma.exam.findMany({
    where: { title: { startsWith: 'Smoke Exam ' } },
  });
  const examIds = exams.map((item) => item.id);
  const attempts = await prisma.examAttempt.findMany({
    where: { examId: { in: examIds } },
  });
  await prisma.submission.deleteMany({
    where: { attemptId: { in: attempts.map((item) => item.id) } },
  });
  await prisma.examAttempt.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.examAssignment.deleteMany({ where: { examId: { in: examIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });

  await prisma.project.deleteMany({
    where: { name: { startsWith: 'Smoke Project ' } },
  });

  const targetIds = [...courseIds, ...examIds, ...questions.map((item) => item.id)];
  await prisma.auditLog.deleteMany({ where: { targetId: { in: targetIds } } });

  console.log('Smoke-test data removed.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
