import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

import { Prisma, PrismaClient } from '@prisma/client';
import 'dotenv/config';

import catalog from './content/catalog.json';
import { buildTopicQuestions, readTopicDefinition } from './content/questions';

interface AssetRecord {
  courseKey: string;
  mimeType: string;
  path: string;
  role: string;
  sha256: string;
  size: number;
}

interface PreparedAsset extends AssetRecord {
  fileId: string;
  originalName: string;
  sourcePath: string;
  storageKey: string;
}

const prisma = new PrismaClient();
const contentDirectory = path.resolve(__dirname, 'content');
const replaceRequested = process.argv.includes('--replace');
const checkOnly = process.argv.includes('--check');
const topicQuestions = catalog.questionTopics.map((topic) => ({
  questions: buildTopicQuestions(
    readTopicDefinition({
      editorKind: topic.subject,
      key: topic.key,
      subjectCode: topic.subject,
    }),
  ),
  topic,
}));

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function sha256(file: Buffer) {
  return createHash('sha256').update(file).digest('hex');
}

function validateCatalog() {
  assert(
    catalog.courses.length === 16,
    'The production catalog needs 16 courses.',
  );
  assert(
    new Set(catalog.courses.map((course) => course.key)).size ===
      catalog.courses.length,
    'Course keys must be unique.',
  );
  assert(
    catalog.questionTopics.length === 14,
    'The production catalog needs 14 question topics.',
  );
  const courseChapters = catalog.courses.reduce(
    (total, course) => total + course.chapters.length,
    0,
  );
  const courseLessons = catalog.courses.reduce(
    (total, course) =>
      total +
      course.chapters.reduce(
        (chapterTotal, chapter) => chapterTotal + chapter.lessons.length,
        0,
      ),
    0,
  );
  assert(
    courseChapters === 80,
    `Expected 80 chapters, received ${courseChapters}.`,
  );
  assert(
    courseLessons === 160,
    `Expected 160 lessons, received ${courseLessons}.`,
  );
  assert(topicQuestions.length === 14, 'Expected 14 question topics.');
  assert(
    topicQuestions.every((topic) => topic.questions.length === 50),
    'Every question topic must contain exactly 50 questions.',
  );
  const questions = topicQuestions.flatMap((topic) => topic.questions);
  assert(
    questions.length === 700,
    `Expected 700 questions, received ${questions.length}.`,
  );
  assert(
    new Set(questions.map((question) => question.key)).size ===
      questions.length,
    'Question keys must be unique.',
  );
  assert(
    new Set(
      questions.map((question) => `${question.title}\n${question.content}`),
    ).size === questions.length,
    'Question text must be unique.',
  );
  const serialized = JSON.stringify({ catalog, questions });
  assert(
    !/(?:\bdemo\b|演示|示例|占位|测试学校)/i.test(serialized),
    'Production content contains an internal or demonstration label.',
  );
}

function validateAssets(): PreparedAsset[] {
  const manifestPath = path.join(contentDirectory, 'asset-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    assets: AssetRecord[];
    version: string;
  };
  assert(
    manifest.version === catalog.version,
    'Asset and catalog versions differ.',
  );
  assert(manifest.assets.length === 144, 'Expected 48 PDFs and 96 images.');
  assert(
    new Set(manifest.assets.map((asset) => asset.path)).size ===
      manifest.assets.length,
    'Asset paths must be unique.',
  );
  return manifest.assets.map((asset) => {
    const sourcePath = path.resolve(contentDirectory, asset.path);
    assert(
      sourcePath.startsWith(`${contentDirectory}${path.sep}`),
      `Asset path escapes content directory: ${asset.path}`,
    );
    const data = readFileSync(sourcePath);
    assert(data.length === asset.size, `Asset size mismatch: ${asset.path}`);
    assert(
      sha256(data) === asset.sha256,
      `Asset checksum mismatch: ${asset.path}`,
    );
    if (asset.mimeType === 'application/pdf') {
      assert(
        data.subarray(0, 5).toString() === '%PDF-',
        `Invalid PDF: ${asset.path}`,
      );
      assert(
        data.subarray(-1024).includes(Buffer.from('%%EOF')),
        `Incomplete PDF: ${asset.path}`,
      );
    } else {
      assert(
        asset.mimeType === 'image/png',
        `Unsupported asset type: ${asset.path}`,
      );
      assert(
        data
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        `Invalid PNG: ${asset.path}`,
      );
    }
    const extension = asset.mimeType === 'application/pdf' ? '.pdf' : '.png';
    const fileId = `content_${sha256(
      Buffer.from(`${asset.courseKey}:${asset.role}:${asset.sha256}`),
    ).slice(0, 24)}`;
    const safeName = `${asset.courseKey}-${asset.role}-${asset.sha256.slice(0, 10)}${extension}`;
    return {
      ...asset,
      fileId,
      originalName: formalAssetName(asset),
      sourcePath,
      storageKey: `${asset.sha256.slice(0, 2)}/${asset.sha256}-${safeName}`,
    };
  });
}

function formalAssetName(asset: AssetRecord) {
  const course = catalog.courses.find(
    (candidate) => candidate.key === asset.courseKey,
  );
  assert(course, `Asset references unknown course: ${asset.courseKey}`);
  const labels: Record<string, string> = {
    'lab-guide': '实验指导',
    cover: '课程封面',
    handbook: '学习手册',
    'teacher-guide': '教师备课与解答',
  };
  if (asset.role.startsWith('slide-')) {
    const index = Number(asset.role.slice('slide-'.length)) - 1;
    return `${course.title}-${course.chapters[index]!.title}.png`;
  }
  const label = labels[asset.role];
  assert(label, `Unknown asset role: ${asset.role}`);
  return `${course.title}-${label}.${asset.mimeType === 'application/pdf' ? 'pdf' : 'png'}`;
}

function id(prefix: string, ...parts: Array<number | string>) {
  const digest = sha256(Buffer.from([prefix, ...parts].join(':'))).slice(0, 24);
  return `${prefix}_${digest}`;
}

function pathLabel(subject: string) {
  if (subject === 'Scratch') return '图形化编程';
  if (subject === 'Python') return 'Python 程序设计';
  if (subject === 'C++' || subject === '算法') return 'C++ 与算法';
  return '人工智能通识';
}

function assetFor(assets: PreparedAsset[], courseKey: string, role: string) {
  const asset = assets.find(
    (candidate) => candidate.courseKey === courseKey && candidate.role === role,
  );
  assert(asset, `Missing asset ${courseKey}/${role}`);
  return asset;
}

async function stageFiles(uploadDirectory: string, assets: PreparedAsset[]) {
  const created: string[] = [];
  try {
    for (const asset of assets) {
      const target = path.resolve(uploadDirectory, asset.storageKey);
      assert(
        target.startsWith(`${uploadDirectory}${path.sep}`),
        `Storage key escapes upload directory: ${asset.storageKey}`,
      );
      if (existsSync(target)) {
        assert(
          sha256(readFileSync(target)) === asset.sha256,
          `Existing upload conflicts with content checksum: ${asset.storageKey}`,
        );
        continue;
      }
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(asset.sourcePath), { flag: 'wx' });
      created.push(target);
    }
  } catch (error) {
    for (const file of created) rmSync(file, { force: true });
    throw error;
  }
  return created;
}

function collectFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const result: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.incoming') continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...collectFiles(target));
    else if (entry.isFile()) result.push(target);
  }
  return result;
}

async function hasTeachingData() {
  const counts = await Promise.all([
    prisma.organization.count(),
    prisma.courseware.count(),
    prisma.question.count(),
    prisma.exam.count(),
  ]);
  return counts.some((count) => count > 0);
}

async function deleteInDependencyOrder(tx: Prisma.TransactionClient) {
  await tx.trainingEnrollment.deleteMany();
  await tx.teacherDevelopmentEvent.deleteMany();
  await tx.practiceAnswer.deleteMany();
  await tx.practiceAttempt.deleteMany();
  await tx.questionPackageGrant.deleteMany();
  await tx.practiceWorkbookItem.deleteMany();
  await tx.practiceWorkbook.deleteMany();
  await tx.questionPackageCategory.deleteMany();
  await tx.questionPackageLevel.deleteMany();
  await tx.questionPackage.deleteMany();
  await tx.questionCategory.updateMany({ data: { parentId: null } });
  await tx.questionCategory.deleteMany();
  await tx.storedFile.deleteMany();
  await tx.studentInvitation.deleteMany();
  await tx.courseGrant.deleteMany();
  await tx.submission.deleteMany();
  await tx.examAttempt.deleteMany();
  await tx.examAssignment.deleteMany();
  await tx.exam.deleteMany();
  await tx.project.deleteMany();
  await tx.editorSession.deleteMany();
  await tx.courseProgress.deleteMany();
  await tx.courseResource.deleteMany();
  await tx.course.deleteMany();
  await tx.coursewareSlide.deleteMany();
  await tx.coursewareSection.deleteMany();
  await tx.coursewareFavorite.deleteMany();
  await tx.courseware.deleteMany();
  await tx.question.deleteMany();
  await tx.classMember.deleteMany();
  await tx.classGroup.deleteMany();
  await tx.membership.deleteMany();
  await tx.auditLog.deleteMany();
  await tx.systemSetting.deleteMany();
  await tx.user.deleteMany();
  await tx.organization.deleteMany();
}

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

async function importContent(
  tx: Prisma.TransactionClient,
  assets: PreparedAsset[],
  adminId: string,
  organizationId: string,
) {
  await tx.user.create({
    data: {
      id: adminId,
      name: process.env.CONTENT_ADMIN_NAME?.trim() || '课程内容管理员',
      phone: process.env.CONTENT_ADMIN_PHONE!,
      platformRole: 'ADMIN',
      status: 'ACTIVE',
    },
  });
  await tx.organization.create({
    data: {
      id: organizationId,
      name:
        process.env.CONTENT_ORGANIZATION_NAME?.trim() ||
        catalog.organization.name,
      slug:
        process.env.CONTENT_ORGANIZATION_SLUG?.trim() ||
        catalog.organization.slug,
      status: 'ACTIVE',
    },
  });
  await tx.membership.create({
    data: {
      id: id('membership', adminId, organizationId),
      role: 'ORG_OWNER',
      tenantId: organizationId,
      userId: adminId,
    },
  });
  await tx.storedFile.createMany({
    data: assets.map((asset) => ({
      id: asset.fileId,
      mimeType: asset.mimeType,
      originalName: asset.originalName,
      ownerId: adminId,
      scope: 'COURSEWARE',
      size: asset.size,
      status: 'ACTIVE',
      storageKey: asset.storageKey,
      tenantId: organizationId,
    })),
  });

  const publishedAt = new Date('2026-08-25T00:00:00.000Z');
  const coursewares: Array<Record<string, unknown>> = [];
  const slides: Array<Record<string, unknown>> = [];
  const sections: Array<Record<string, unknown>> = [];
  const courses: Array<Record<string, unknown>> = [];
  const resources: Array<Record<string, unknown>> = [];

  for (const course of catalog.courses) {
    const coursewareId = id('courseware', catalog.version, course.key);
    const cover = assetFor(assets, course.key, 'cover');
    const slideAssets = course.chapters.map((_, index) =>
      assetFor(assets, course.key, `slide-${index + 1}`),
    );
    const details = [
      `<h1>${course.title}</h1>`,
      `<p>${course.summary}</p>`,
      `<h2>学习目标</h2><ul>${course.goals.map((goal) => `<li>${goal}</li>`).join('')}</ul>`,
      `<h2>学习准备</h2><p>${course.prerequisites.join('；')}。</p>`,
      ...slideAssets.map(
        (asset, index) =>
          `<h2>${course.chapters[index]!.title}</h2><img src="courseware-file://${asset.fileId}" alt="${course.chapters[index]!.title}" width="960">`,
      ),
    ].join('');
    coursewares.push({
      authorId: adminId,
      courseType: 'SYSTEM_LESSON',
      coverFileId: cover.fileId,
      description: course.summary,
      details,
      examCategory: pathLabel(course.subject),
      id: coursewareId,
      level: course.level,
      publishedAt,
      status: 'PUBLISHED',
      subject: course.subject,
      tags: JSON.stringify([
        pathLabel(course.subject),
        course.level,
        course.age,
      ]),
      tenantId: organizationId,
      title: course.title,
      visibility: 'PLATFORM',
    });
    course.chapters.forEach((chapter, chapterIndex) => {
      slides.push({
        altText: `${course.title}：${chapter.title}`,
        coursewareId,
        fileId: slideAssets[chapterIndex]!.fileId,
        id: id('slide', course.key, chapterIndex),
        sortOrder: chapterIndex,
        tenantId: organizationId,
      });
      const sectionId = id('section', course.key, chapterIndex);
      sections.push({
        coursewareId,
        id: sectionId,
        sortOrder: chapterIndex,
        tenantId: organizationId,
        title: chapter.title,
      });
      chapter.lessons.forEach((lesson, lessonIndex) => {
        const courseId = id('course', course.key, chapterIndex, lessonIndex);
        courses.push({
          description: `本课时围绕“${chapter.concepts}”展开。学习任务：${lesson.focus}。完成本章实践“${chapter.project}”中的对应步骤，并保存可检查的运行结果与修改记录。`,
          id: courseId,
          sectionId,
          sortOrder: chapterIndex * 2 + lessonIndex,
          status: 'ACTIVE',
          tenantId: organizationId,
          title: lesson.title,
        });
        const resourceRole = lessonIndex === 0 ? 'handbook' : 'lab-guide';
        const resource = assetFor(assets, course.key, resourceRole);
        resources.push({
          courseId,
          fileId: resource.fileId,
          id: id('resource', course.key, chapterIndex, lessonIndex),
          resourceKind: 'DOCUMENT',
          sortOrder: chapterIndex,
          sourceType: 'UPLOAD',
          status: 'ACTIVE',
          tenantId: organizationId,
          title:
            lessonIndex === 0
              ? `${course.title}学习手册`
              : `${course.title}实验指导`,
        });
      });
    });
  }

  const pathKeys = [...new Set(catalog.courses.map((course) => course.path))];
  for (const pathKey of pathKeys) {
    const pathCourses = catalog.courses.filter(
      (course) => course.path === pathKey,
    );
    const subject = pathCourses[0]!.subject;
    const coursewareId = id('teacher-library', catalog.version, pathKey);
    coursewares.push({
      authorId: adminId,
      courseType: 'SYSTEM_LESSON',
      description: `${pathCourses[0]!.path}教学路径的教师备课、任务组织与评价资料。`,
      details:
        '<h1>教师备课资料</h1><p>本资料库仅供获得机构教师权限的账号备课使用，不参与学生学习路径展示。</p>',
      examCategory: '教师备课',
      id: coursewareId,
      level: '教师用',
      publishedAt: null,
      status: 'DRAFT',
      subject,
      tags: JSON.stringify(['教师备课', '课堂实施', '评价建议']),
      tenantId: organizationId,
      title: `${pathLabel(subject)}教师备课资料`,
      visibility: 'PRIVATE',
    });
    const sectionId = id('teacher-section', pathKey);
    sections.push({
      coursewareId,
      id: sectionId,
      sortOrder: 0,
      tenantId: organizationId,
      title: '课程实施与评价',
    });
    const courseId = id('teacher-course', pathKey);
    courses.push({
      description:
        '包含对应学习路径各课程的教师用书，供教师安排课堂、识别常见问题和组织表现性评价。',
      id: courseId,
      sectionId,
      sortOrder: 0,
      status: 'ACTIVE',
      tenantId: organizationId,
      title: '备课指南与评价建议',
    });
    pathCourses.forEach((course, index) =>
      resources.push({
        courseId,
        fileId: assetFor(assets, course.key, 'teacher-guide').fileId,
        id: id('teacher-resource', course.key),
        resourceKind: 'DOCUMENT',
        sortOrder: index,
        sourceType: 'UPLOAD',
        status: 'ACTIVE',
        tenantId: organizationId,
        title: `${course.title}教师备课与解答`,
      }),
    );
  }

  for (const part of chunks(coursewares, 40))
    await tx.courseware.createMany({ data: part as never });
  for (const part of chunks(slides, 40))
    await tx.coursewareSlide.createMany({ data: part as never });
  for (const part of chunks(sections, 40))
    await tx.coursewareSection.createMany({ data: part as never });
  for (const part of chunks(courses, 40))
    await tx.course.createMany({ data: part as never });
  for (const part of chunks(resources, 40))
    await tx.courseResource.createMany({ data: part as never });

  const parentCategories = [
    ['Scratch', 'sc'],
    ['Python', 'py'],
    ['C++', 'cpp'],
    ['人工智能', 'ai'],
  ] as const;
  await tx.questionCategory.createMany({
    data: parentCategories.map(([name, code], index) => ({
      id: `content_category_path_${code}`,
      name,
      sortOrder: index,
      status: 'PUBLISHED',
    })),
  });
  await tx.questionCategory.createMany({
    data: catalog.questionTopics.map((topic, index) => ({
      id: id('category', topic.key),
      name: topic.title,
      parentId:
        topic.subject === 'Scratch'
          ? 'content_category_path_sc'
          : topic.subject === 'Python'
            ? 'content_category_path_py'
            : topic.subject === '人工智能' || topic.subject === '生成式人工智能'
              ? 'content_category_path_ai'
              : 'content_category_path_cpp',
      sortOrder: index,
      status: 'PUBLISHED',
    })),
  });

  const questions: Array<Record<string, unknown>> = [];
  const packages: Array<Record<string, unknown>> = [];
  const levels: Array<Record<string, unknown>> = [];
  const packageCategories: Array<Record<string, unknown>> = [];
  const workbooks: Array<Record<string, unknown>> = [];
  const workbookItems: Array<Record<string, unknown>> = [];
  const exams: Array<Record<string, unknown>> = [];

  for (const { topic, questions: topicQuestionSet } of topicQuestions) {
    const packageId = id('package', topic.key);
    packages.push({
      authorId: adminId,
      coverUrl: null,
      description: topic.description,
      examCategory: topic.examCategory,
      id: packageId,
      publishedAt,
      status: 'PUBLISHED',
      subject: topic.subject,
      tenantId: organizationId,
      title: topic.title,
      year: topic.year,
    });
    topic.levels.forEach((level, index) =>
      levels.push({
        id: id('level', topic.key, level),
        level,
        packageId,
        sortOrder: index,
      }),
    );
    packageCategories.push({
      categoryId: id('category', topic.key),
      packageId,
    });
    topicQuestionSet.forEach((question, index) => {
      const questionId = id('question', catalog.version, topic.key, index);
      questions.push({
        answer: JSON.stringify(question.answer),
        authorId: adminId,
        content: question.content,
        createdAt: publishedAt,
        difficulty: question.difficulty,
        editorKind: question.editorKind,
        estimatedMinutes: question.estimatedMinutes,
        explanation: question.explanation,
        id: questionId,
        knowledgePoint: question.knowledgePoint,
        options: JSON.stringify(question.options),
        points: question.points,
        rubric: JSON.stringify(
          question.type === 'PROGRAMMING'
            ? [
                { id: 'analysis', label: '问题分析与步骤设计', points: 4 },
                { id: 'correctness', label: '核心逻辑与结果正确', points: 4 },
                { id: 'verification', label: '边界处理与验证说明', points: 2 },
              ]
            : [],
        ),
        status: 'PUBLISHED',
        tenantId: organizationId,
        title: question.title,
        type: question.type,
      });
    });
    const ranges = [
      [0, 18],
      [18, 34],
      [34, 50],
    ];
    ranges.forEach(([start, end], workbookIndex) => {
      const workbookId = id('workbook', topic.key, workbookIndex);
      workbooks.push({
        authorId: adminId,
        description: `围绕“${topic.title}”，按基础理解、综合辨析和任务应用三个层次组织的独立练习。每道题均提供答案与解析。`,
        id: workbookId,
        packageId,
        publishedAt,
        sortOrder: workbookIndex,
        status: 'PUBLISHED',
        tenantId: organizationId,
        title: `${topic.title}·${topic.levels[workbookIndex]}练习`,
      });
      for (
        let questionIndex = start!;
        questionIndex < end!;
        questionIndex += 1
      ) {
        workbookItems.push({
          id: id('workbook-item', topic.key, workbookIndex, questionIndex),
          questionId: id('question', catalog.version, topic.key, questionIndex),
          sortOrder: questionIndex - start!,
          tenantId: organizationId,
          workbookId,
        });
      }
    });
    const selectedIndexes = [
      0, 1, 2, 10, 11, 20, 21, 25, 26, 30, 31, 35, 36, 37, 38, 39, 40, 41, 42,
      43,
    ];
    const snapshot = selectedIndexes.map((index) => {
      const source = topicQuestionSet[index]!;
      return {
        answer: source.answer,
        content: source.content,
        difficulty: source.difficulty,
        editorKind: source.editorKind,
        estimatedMinutes: source.estimatedMinutes,
        explanation: source.explanation,
        id: id('question', catalog.version, topic.key, index),
        knowledgePoint: source.knowledgePoint,
        options: source.options,
        points: source.points,
        rubric:
          source.type === 'PROGRAMMING'
            ? [
                { id: 'analysis', label: '问题分析与步骤设计', points: 4 },
                { id: 'correctness', label: '核心逻辑与结果正确', points: 4 },
                { id: 'verification', label: '边界处理与验证说明', points: 2 },
              ]
            : [],
        title: source.title,
        type: source.type,
      };
    });
    exams.push({
      allowAnswerRelease: false,
      attempts: 1,
      authorId: adminId,
      closeAt: null,
      durationMinutes: 45,
      id: id('exam', catalog.version, topic.key),
      instructions:
        '请在规定时间内独立完成。编程题需保存可运行程序；概念题请先读清条件再作答。试卷发布前由授课教师设置开放时间与分配范围。',
      kind: 'CUSTOM',
      mode: 'TIMED',
      openAt: null,
      publishedAt: null,
      questionCount: snapshot.length,
      questionSnapshot: JSON.stringify(snapshot),
      status: 'DRAFT',
      tenantId: organizationId,
      title: `${topic.title}阶段测评`,
    });
  }

  for (const part of chunks(questions, 50)) {
    await tx.question.createMany({ data: part as never });
  }
  await tx.questionPackage.createMany({ data: packages as never });
  await tx.questionPackageLevel.createMany({ data: levels as never });
  await tx.questionPackageCategory.createMany({
    data: packageCategories as never,
  });
  await tx.practiceWorkbook.createMany({ data: workbooks as never });
  await tx.practiceWorkbookItem.createMany({ data: workbookItems as never });
  await tx.exam.createMany({ data: exams as never });
}

async function verifyImport(tx: Prisma.TransactionClient) {
  const [
    assets,
    courseware,
    sections,
    courses,
    questions,
    packages,
    workbooks,
    workbookItems,
    exams,
    attempts,
    students,
  ] = await Promise.all([
    tx.storedFile.count(),
    tx.courseware.count(),
    tx.coursewareSection.count(),
    tx.course.count(),
    tx.question.count(),
    tx.questionPackage.count(),
    tx.practiceWorkbook.count(),
    tx.practiceWorkbookItem.count(),
    tx.exam.count(),
    tx.examAttempt.count(),
    tx.membership.count({ where: { role: 'STUDENT' } }),
  ]);
  assert(assets === 144, `Stored file count is ${assets}.`);
  assert(courseware === 20, `Courseware count is ${courseware}.`);
  assert(sections === 84, `Section count is ${sections}.`);
  assert(courses === 164, `Course count is ${courses}.`);
  assert(questions === 700, `Question count is ${questions}.`);
  assert(packages === 14, `Package count is ${packages}.`);
  assert(workbooks === 42, `Workbook count is ${workbooks}.`);
  assert(workbookItems === 700, `Workbook item count is ${workbookItems}.`);
  assert(exams === 14, `Exam count is ${exams}.`);
  assert(
    attempts === 0,
    'Content initialization must not create learning attempts.',
  );
  assert(
    students === 0,
    'Content initialization must not create learner accounts.',
  );
  return {
    assets,
    chapters: 80,
    courseware,
    coursePrograms: courseware - 4,
    examinations: exams,
    lessons: courses - 4,
    packages,
    pdfs: 48,
    questions,
    teacherLibraries: 4,
    workbooks,
  };
}

async function main() {
  validateCatalog();
  const assets = validateAssets();
  if (checkOnly) {
    const stats = {
      assets: assets.length,
      chapters: 80,
      coursePrograms: 16,
      examinations: 14,
      lessons: 160,
      packages: 14,
      pdfs: 48,
      questions: 700,
      workbooks: 42,
    };
    console.log('内容包校验通过：');
    console.log(JSON.stringify(stats, null, 2));
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for initialization.');
  }
  assert(
    process.env.CONTENT_ADMIN_PHONE?.trim(),
    'CONTENT_ADMIN_PHONE is required to create the production administrator.',
  );
  assert(
    /^1\d{10}$/.test(process.env.CONTENT_ADMIN_PHONE.trim()),
    'CONTENT_ADMIN_PHONE must be an 11 digit mainland mobile number.',
  );
  assert(
    !replaceRequested ||
      process.env.CONTENT_REPLACE_CONFIRM === 'REPLACE_ALL_TEACHING_DATA',
    'Replacement requires CONTENT_REPLACE_CONFIRM=REPLACE_ALL_TEACHING_DATA.',
  );
  const occupied = await hasTeachingData();
  if (occupied && !replaceRequested) {
    throw new Error(
      'The database already contains teaching data. Back up first and pass --replace with the replacement confirmation.',
    );
  }
  const uploadDirectory = path.resolve(
    process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads',
  );
  const createdFiles = await stageFiles(uploadDirectory, assets);
  const adminId = id('admin', process.env.CONTENT_ADMIN_PHONE.trim());
  const organizationId = id(
    'organization',
    process.env.CONTENT_ORGANIZATION_SLUG?.trim() || catalog.organization.slug,
  );
  let committed = false;
  try {
    const stats = await prisma.$transaction(
      async (tx) => {
        if (replaceRequested) await deleteInDependencyOrder(tx);
        await importContent(tx, assets, adminId, organizationId);
        return verifyImport(tx);
      },
      { timeout: 180_000 },
    );
    committed = true;
    if (replaceRequested) {
      const retained = new Set(
        assets.map((asset) => path.resolve(uploadDirectory, asset.storageKey)),
      );
      for (const file of collectFiles(uploadDirectory)) {
        if (!retained.has(path.resolve(file))) {
          try {
            rmSync(file, { force: true });
          } catch (error) {
            console.warn(
              `旧上传文件未能清理，可在备份确认后手动移除：${file} (${
                error instanceof Error ? error.message : String(error)
              })`,
            );
          }
        }
      }
    }
    console.log('正式内容库初始化完成：');
    console.log(JSON.stringify(stats, null, 2));
    console.log(
      `机构：${process.env.CONTENT_ORGANIZATION_NAME?.trim() || catalog.organization.name}`,
    );
    console.log(`管理员：${process.env.CONTENT_ADMIN_PHONE.trim()}`);
    console.log(`上传目录：${uploadDirectory}`);
  } catch (error) {
    if (!committed) {
      for (const file of createdFiles) rmSync(file, { force: true });
    }
    throw error;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
