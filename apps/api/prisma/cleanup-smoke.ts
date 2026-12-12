import 'dotenv/config';

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const coursewares = await prisma.courseware.findMany({
    where: { title: { startsWith: 'Smoke Courseware ' } },
    include: {
      sections: {
        include: {
          courses: {
            include: { resources: true },
          },
        },
      },
      slides: true,
    },
  });
  const coursewareIds = coursewares.map((item) => item.id);
  const coursewareFileIds = [
    ...coursewares.map((item) => item.coverFileId).filter(Boolean),
    ...coursewares.flatMap((item) => item.slides.map((slide) => slide.fileId)),
    ...coursewares.flatMap((item) =>
      item.sections.flatMap((section) =>
        section.courses.flatMap((course) =>
          course.resources.map((resource) => resource.fileId),
        ),
      ),
    ),
  ].filter((id): id is string => Boolean(id));
  await prisma.courseware.deleteMany({
    where: { id: { in: coursewareIds } },
  });
  await prisma.storedFile.deleteMany({
    where: { id: { in: coursewareFileIds } },
  });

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

  const targetIds = [
    ...coursewareIds,
    ...examIds,
    ...questions.map((item) => item.id),
  ];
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
