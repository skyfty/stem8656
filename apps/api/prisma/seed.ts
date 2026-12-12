import type { User } from '@prisma/client';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';

import 'dotenv/config';

const prisma = new PrismaClient();

const SCRATCH_DEMO_BASE64 =
  'UEsDBBQAAAAIAMCOi10S/C5mmwIAADUFAAAMAAAAcHJvamVjdC5qc29ujVRNa9tAEP0rZc6LkSN/RbcS0lJIKVQ5tAQTRtqRLbLaNbsrx67RofRSSik95lISCumphV4LCf0ziZtb/kJZy5Kdul8XodHuzLyZ955mQBNL0qRKGggO+gws6gFZF8wgVllG0gWzgsE45aT2NUozQk0ynkLQ9hgInJJ+ojlpCLzlrdCiJQhASWCQmtDigCCwOicGkVDxUVVSiTwjCJqex8DSxO6rcEQUD/dQDvJFksyFYDBGnWIkaJkX51qTtDvK2EW+x0Cie4GyFYO4PCrnQGPIPuIQAPfbfrsd+7zV7W51qZn0PJ94J8FWK4kw6gEDrSzaVMkdkpb0cwj8jseAo8UHSmdoIQAzHkDd8frLp6tvZ/OT0x/vX22kP4Og1fMYZLxNE/sfABquduF4oGykIHC9jcolX9IjUlPxEWmFPMZlXLDZatMJCkMMpovN/MqiSSOxYuNOkTV2IEIpHaczkCV0g1Ooak4WzyQlwZeJahQr7vZBY5L28HhIMhE4iEUaHxF3MpCjvOpihsjVcY1zoSdbcW3VaI/GJEqI7jZOVzDKO3UxCHd3QggOIEM7PJR5FpEGttVn8Hg3DO8/3HVnTlnA4Ory7Pr88vbi7fzzx5vv7+Yfzq9ff12n7/biJfSLFZ5qB3+YVCh1ZA4NThOlDcUG1rEvR7szaVHUqpmfnN68uQQGPNUUO8FAsF0v1qQvKles26u5YYRKbaGdOk4BhbiH2ukFfuuSdSn9wSItHjXjjh9FnW3sIkYetpptP0q2Oe91IoyBQZTaDEdPySiRl9Cbf3NIPeuGN5y6N/zmPtZ++Rea2i9rxrjzV+EaBwO3sYqDPoOMLDrtGMrGbq/gN7yGBwzGGQTgNbYWAQ5KEUDBIFMytUovNlf8BFBLAwQUAAAACADAjotd7r+QeaUAAADrAAAAJAAAAGQzNTM1NWMzZDQ3NzI3ZTFmODAzZWQ2ZmE0NGZiYWI4LnN2Z3WPPwvCMBTEv8rjuTevf0haaTq7OAji4FaSpglELW1o6reXUNDJ4eC443dw7bKOsD38c5FoQ5iOjMUYs1hmr3lkBRGxZR0RotPBSmw4IdjBjTZIFAVh186DCn9rMM57iQdtjDAGWdcqNys/gNokipoQ1FtiXhHCLFH8AGN0znkCpj5Y0BLPBDwnuBQVQVXvSsG14bu5iYLgRPfvRi9MqSltpA/dB1BLAwQUAAAACADAjotdM7EIqLEAAAAtAQAAJAAAADRkYjFjNjNiYjI2OWE3YWFiMGE0MTUzYmY5ZGQ4NmJhYy5zdmd90M0OwiAMB/BXaerZgcyPaoZv4MFHUAaDiGxhKPr2ZtmyRA+emn/za5q26p8NvO4+9BJtSt2BsZxzkcuijQ0TnHPWPxuE7OpkJa4ER7DaNTaN4VgpF5XXoF4StxxBvccaJW4EgnHeS1yUdK0NIfviazHywUWJNGtjzA/d0X/aXZKFWuKpJNgRnLcc9gQkYBgcaWiDRuhTbG96GpzScjqO5oZ3QatLJzG2j1APC4YvHD9QSwECFAAUAAAACADAjotd7r+QeaUAAADrAAAAJAAAAAAAAAAAAAAAAADFAgAAZDM1MzU1YzNkNDc3MjdlMWY4MDNlZDZmYTQ0ZmJhYjguc3ZnUEsBAhQAFAAAAAgAwI6LXTOxCKixAAAALQEAACQAAAAAAAAAAAAAAAAArAMAADRkYjFjNjNiYjY5YTdhYWIwYTQxNTNiZjlkZDg2YmFjLnN2Z1BLBQYAAAAAAwADAN4AAACfBAAAAAA=';

function crc32(buffer: Buffer) {
  let crc = 0xFF_FF_FF_FF;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xED_B8_83_20 : 0);
    }
  }
  return (crc ^ 0xFF_FF_FF_FF) >>> 0;
}

function createZip(files: Array<{ data: Buffer; name: string }>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const checksum = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04_03_4B_50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x08_00, 6);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, file.data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02_01_4B_50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x08_00, 8);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(file.data.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + file.data.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06_05_4B_50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function createScratchDemoBase64() {
  const assetNames = [
    'cd21514d0531fdffb22204e0ec5ed84a.svg',
    '83a9787d4cb6f3b7632b4ddfebf74367.wav',
    'bcf454acf82e4504149f7ffe07081dbc.svg',
    '0fb9be3e8397c983338cb71dc84d0b25.svg',
    '83c36d806dc92327b9e7049a565c6bff.wav',
  ];
  const assetDirectory = [
    path.resolve(__dirname, 'scratch-assets'),
    path.resolve(
      __dirname,
      '../../scratch-editor/node_modules/@scratch/scratch-gui/src/lib/default-project',
    ),
  ].find((directory) =>
    assetNames.every((name) => existsSync(path.join(directory, name))),
  );
  if (!assetDirectory) {
    throw new Error('Unable to locate the Scratch default project assets.');
  }
  const assets = assetNames.map((name) => ({
    data: readFileSync(path.join(assetDirectory, name)),
    name,
  }));
  const project = {
    extensions: [],
    meta: { agent: '', semver: '3.0.0', vm: '15.4.0' },
    monitors: [],
    targets: [
      {
        blocks: {},
        broadcasts: {},
        comments: {},
        costumes: [
          {
            assetId: 'cd21514d0531fdffb22204e0ec5ed84a',
            dataFormat: 'svg',
            md5ext: 'cd21514d0531fdffb22204e0ec5ed84a.svg',
            name: '学习星球',
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
        currentCostume: 0,
        isStage: true,
        layerOrder: 0,
        lists: {},
        name: 'Stage',
        sounds: [
          {
            assetId: '83a9787d4cb6f3b7632b4ddfebf74367',
            dataFormat: 'wav',
            format: '',
            md5ext: '83a9787d4cb6f3b7632b4ddfebf74367.wav',
            name: 'pop',
            rate: 11_025,
            sampleCount: 258,
          },
        ],
        tempo: 60,
        textToSpeechLanguage: null,
        variables: {},
        videoState: 'on',
        videoTransparency: 50,
        volume: 100,
      },
      {
        blocks: {},
        broadcasts: {},
        comments: {},
        costumes: [
          {
            assetId: 'bcf454acf82e4504149f7ffe07081dbc',
            bitmapResolution: 1,
            dataFormat: 'svg',
            md5ext: 'bcf454acf82e4504149f7ffe07081dbc.svg',
            name: '星芽造型 1',
            rotationCenterX: 48,
            rotationCenterY: 50,
          },
          {
            assetId: '0fb9be3e8397c983338cb71dc84d0b25',
            bitmapResolution: 1,
            dataFormat: 'svg',
            md5ext: '0fb9be3e8397c983338cb71dc84d0b25.svg',
            name: '星芽造型 2',
            rotationCenterX: 46,
            rotationCenterY: 53,
          },
        ],
        currentCostume: 0,
        direction: 90,
        draggable: false,
        isStage: false,
        layerOrder: 1,
        lists: {},
        name: '星芽',
        rotationStyle: 'all around',
        size: 100,
        sounds: [
          {
            assetId: '83c36d806dc92327b9e7049a565c6bff',
            dataFormat: 'wav',
            format: '',
            md5ext: '83c36d806dc92327b9e7049a565c6bff.wav',
            name: 'Meow',
            rate: 22_050,
            sampleCount: 18_688,
          },
        ],
        variables: {},
        visible: true,
        volume: 100,
        x: 0,
        y: 0,
      },
    ],
  };
  return createZip([
    { data: Buffer.from(JSON.stringify(project)), name: 'project.json' },
    ...assets,
  ]).toString('base64');
}

const teacherPhone = '13800000001';
const studentPhones = [
  '13800000002',
  '13800000003',
  '13800000004',
  '13800000005',
  '13800000006',
  '13800000007',
  '13800000008',
  '13800000009',
];

async function main() {
  await prisma.$transaction([
    prisma.trainingEnrollment.deleteMany(),
    prisma.teacherDevelopmentEvent.deleteMany(),
    prisma.practiceAnswer.deleteMany(),
    prisma.practiceAttempt.deleteMany(),
    prisma.questionPackageGrant.deleteMany(),
    prisma.practiceWorkbookItem.deleteMany(),
    prisma.practiceWorkbook.deleteMany(),
    prisma.questionPackageCategory.deleteMany(),
    prisma.questionPackageLevel.deleteMany(),
    prisma.questionPackage.deleteMany(),
    prisma.questionCategory.updateMany({ data: { parentId: null } }),
    prisma.questionCategory.deleteMany(),
    prisma.storedFile.deleteMany(),
    prisma.studentInvitation.deleteMany(),
    prisma.courseGrant.deleteMany(),
    prisma.submission.deleteMany(),
    prisma.examAttempt.deleteMany(),
    prisma.examAssignment.deleteMany(),
    prisma.exam.deleteMany(),
    prisma.project.deleteMany(),
    prisma.editorSession.deleteMany(),
    prisma.courseProgress.deleteMany(),
    prisma.courseResource.deleteMany(),
    prisma.course.deleteMany(),
    prisma.coursewareSlide.deleteMany(),
    prisma.coursewareSection.deleteMany(),
    prisma.coursewareFavorite.deleteMany(),
    prisma.courseware.deleteMany(),
    prisma.question.deleteMany(),
    prisma.classMember.deleteMany(),
    prisma.classGroup.deleteMany(),
    prisma.membership.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.systemSetting.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
  ]);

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
    create: { name: '演示教师', phone: teacherPhone },
    update: { name: '演示教师', status: 'ACTIVE' },
    where: { phone: teacherPhone },
  });
  const organization = await prisma.organization.upsert({
    create: { name: '演示编程学校', slug: 'demo-school' },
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

  const studentNames = [
    '演示学员',
    '林小星',
    '周果果',
    '陈一诺',
    '赵小满',
    '孙乐乐',
    '钱多多',
    '吴星河',
  ];
  const students: User[] = [];
  for (const [index, phone] of studentPhones.entries()) {
    const student = await prisma.user.upsert({
      create: { name: studentNames[index], phone },
      update: { name: studentNames[index], status: 'ACTIVE' },
      where: { phone },
    });
    students.push(student);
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
  }

  const classDefinitions = [
    {
      id: 'demo-class-python',
      inviteCode: 'STEM86-DEMO',
      name: 'Python 探索班',
    },
    {
      id: 'demo-class-scratch',
      inviteCode: 'SCRATCH-STAR',
      name: 'Scratch 星际班',
    },
    { id: 'demo-class-cpp', inviteCode: 'CPP-QUEST', name: 'C++ 算法小队' },
  ];
  for (const definition of classDefinitions) {
    const group = await prisma.classGroup.upsert({
      create: {
        id: definition.id,
        inviteCode: definition.inviteCode,
        name: definition.name,
        teacherId: teacher.id,
        tenantId: organization.id,
      },
      update: { name: definition.name, status: 'ACTIVE' },
      where: { id: definition.id },
    });
    const members = students.slice(
      definition.id === 'demo-class-scratch'
        ? 0
        : (definition.id === 'demo-class-python'
          ? 2
          : 5),
      definition.id === 'demo-class-scratch'
        ? 3
        : (definition.id === 'demo-class-python'
          ? 5
          : 8),
    );
    for (const student of members) {
      await prisma.classMember.upsert({
        create: {
          classId: group.id,
          studentId: student.id,
          tenantId: organization.id,
        },
        update: { status: 'ACTIVE' },
        where: {
          classId_studentId: { classId: group.id, studentId: student.id },
        },
      });
    }
  }

  const courseDefinitions = [
    [
      'demo-course-scratch',
      'Scratch 创意动画星球',
      'Scratch',
      'SYSTEM_LESSON',
      '',
      '入门',
      'PLATFORM',
    ],
    [
      'demo-course-python',
      'Python 语法探索课',
      'Python',
      'SYSTEM_LESSON',
      '',
      '入门',
      'PLATFORM',
    ],
    [
      'demo-course-cpp',
      'C++ 逻辑启航',
      'C++',
      'SYSTEM_LESSON',
      '',
      '基础',
      'PLATFORM',
    ],
    [
      'demo-course-ai',
      'AI 小侦探启蒙课',
      'AI',
      'SYSTEM_LESSON',
      '',
      '入门',
      'PLATFORM',
    ],
    [
      'demo-course-level',
      '蓝桥青少年等级考试真题精讲',
      'Scratch',
      'EXAM_PAPER',
      '等级考试',
      '一级',
      'PLATFORM',
    ],
    [
      'demo-course-stema',
      'STEMA 计算思维挑战卷',
      '计算思维',
      'EXAM_PAPER',
      'STEMA考试',
      '中级',
      'PLATFORM',
    ],
    [
      'demo-course-python-project',
      '我的第一个 Python 项目',
      'Python',
      'SYSTEM_LESSON',
      '',
      '进阶',
      'ORG',
    ],
    [
      'demo-course-lanqiao',
      '蓝桥杯青少组集训',
      'C++',
      'EXAM_PAPER',
      '蓝桥杯大赛青少组',
      '提高',
      'ORG',
    ],
    [
      'demo-course-noi',
      '信息学奥赛入门挑战',
      'C++',
      'EXAM_PAPER',
      '信息学奥赛',
      '进阶',
      'ORG',
    ],
    [
      'demo-course-scratch-game',
      'Scratch 游戏工坊',
      'Scratch',
      'SYSTEM_LESSON',
      '',
      '进阶',
      'PRIVATE',
    ],
  ] as const;

  for (const [
    id,
    title,
    subject,
    courseType,
    examCategory,
    level,
    visibility,
  ] of courseDefinitions) {
    const courseware = await prisma.courseware.upsert({
      create: {
        authorId: teacher.id,
        courseType,
        description: `${title}的原创演示课件，包含可浏览的章节、课时和课堂练习。`,
        examCategory,
        id,
        level,
        publishedAt: new Date(),
        status: 'PUBLISHED',
        subject,
        tags: JSON.stringify([subject, level, examCategory || '常规课']),
        tenantId: organization.id,
        title,
        visibility,
      },
      update: {
        courseType,
        description: `${title}的原创演示课件，包含可浏览的章节、课时和课堂练习。`,
        examCategory,
        level,
        publishedAt: new Date(),
        status: 'PUBLISHED',
        subject,
        tags: JSON.stringify([subject, level, examCategory || '常规课']),
        title,
        visibility,
      },
      where: { id },
    });
    const section = await prisma.coursewareSection.upsert({
      create: {
        coursewareId: courseware.id,
        id: `${id}-section`,
        sortOrder: 0,
        tenantId: organization.id,
        title: '第一章 · 开启探索',
      },
      update: {},
      where: { id: `${id}-section` },
    });
    for (let courseIndex = 0; courseIndex < 3; courseIndex += 1) {
      const courseId = `${id}-course-${courseIndex + 1}`;
      const course = await prisma.course.upsert({
        create: {
          description: `围绕“${title}”完成的第 ${courseIndex + 1} 节课堂任务。`,
          id: courseId,
          sectionId: section.id,
          sortOrder: courseIndex,
          tenantId: organization.id,
          title:
            courseIndex === 0
              ? '认识任务与目标'
              : courseIndex === 1
                ? '核心知识讲解'
                : '动手完成挑战',
        },
        update: {},
        where: { id: courseId },
      });
      await prisma.courseResource.upsert({
        create: {
          courseId: course.id,
          externalUrl:
            courseIndex === 0
              ? 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'
              : 'https://scratch.mit.edu/',
          id: `${courseId}-resource-1`,
          resourceKind: courseIndex === 0 ? 'DOCUMENT' : 'LINK',
          sortOrder: 0,
          sourceType: 'LINK',
          tenantId: organization.id,
          title: courseIndex === 0 ? '课堂讲义 PDF' : '在线学习资源',
        },
        update: {},
        where: { id: `${courseId}-resource-1` },
      });
    }
  }

  for (const favoriteCourseId of [
    'demo-course-python',
    'demo-course-scratch',
  ]) {
    await prisma.coursewareFavorite.upsert({
      create: {
        coursewareId: favoriteCourseId,
        tenantId: organization.id,
        userId: teacher.id,
      },
      update: {},
      where: {
        coursewareId_userId: {
          coursewareId: favoriteCourseId,
          userId: teacher.id,
        },
      },
    });
  }

  const questionDefinitions = [
    [
      'demo-q1',
      'SINGLE',
      'print 函数',
      '哪个函数可以在屏幕上输出文字？',
      ['input()', 'print()', 'len()', 'range()'],
      'B',
      'print() 会把内容输出到控制台。',
      'EASY',
      '基础语法',
      '',
    ],
    [
      'demo-q2',
      'JUDGE',
      '循环判断',
      'for 循环可以重复执行一段程序。',
      ['正确', '错误'],
      true,
      'for 是常见的循环结构。',
      'EASY',
      '循环结构',
      '',
    ],
    [
      'demo-q3',
      'FILL',
      'range 区间',
      'range(1, 6) 会得到几个整数？',
      [],
      '5',
      'range 不包含结束值，共产生 1 到 5。',
      'MEDIUM',
      '循环结构',
      '',
    ],
    [
      'demo-q4',
      'PROGRAMMING',
      '数字火箭',
      '输出 1 到 10，每行一个数字。',
      [],
      null,
      '使用循环依次输出即可。',
      'MEDIUM',
      '循环结构',
      'python',
    ],
    [
      'demo-q5',
      'SINGLE',
      '角色与舞台',
      '哪个区域用来展示动画运行效果？',
      ['舞台', '积木区', '角色列表', '工具栏'],
      'A',
      '舞台负责展示角色和背景的变化。',
      'EASY',
      '图形化编程',
      '',
    ],
    [
      'demo-q6',
      'PROGRAMMING',
      '让角色动起来',
      '制作角色左右移动并播放声音的作品。',
      [],
      null,
      '可以组合移动、重复和声音积木。',
      'MEDIUM',
      '事件与运动',
      'scratch',
    ],
    [
      'demo-q7',
      'SINGLE',
      '变量类型',
      '保存整数 42 最适合使用哪个类型？',
      ['string', 'int', 'bool', 'char'],
      'B',
      'int 用于保存整数。',
      'EASY',
      '基础语法',
      '',
    ],
    [
      'demo-q8',
      'PROGRAMMING',
      '数组求和',
      '输入 5 个整数并输出它们的和。',
      [],
      null,
      '遍历数组并累加每个元素。',
      'MEDIUM',
      '数组与循环',
      'cpp',
    ],
    [
      'demo-q9',
      'MULTIPLE',
      '问题拆解',
      '下列哪些做法有助于拆解复杂问题？',
      ['找出子任务', '忽略输入条件', '画流程图', '先做小范围验证'],
      ['A', 'C', 'D'],
      '把问题拆分并验证是常见方法。',
      'MEDIUM',
      '问题拆解',
      '',
    ],
    [
      'demo-q10',
      'SINGLE',
      '人工智能识别',
      '让计算机从图片中识别猫和狗属于什么任务？',
      ['图像分类', '文字排版', '文件压缩', '排序'],
      'A',
      '识别图片类别属于图像分类。',
      'EASY',
      '人工智能',
      '',
    ],
    [
      'demo-q11',
      'JUDGE',
      '传感器判断',
      '温度传感器可以用来感知环境温度。',
      ['正确', '错误'],
      true,
      '温度传感器会把温度转换为可读取的数据。',
      'EASY',
      '传感器',
      '',
    ],
    [
      'demo-q12',
      'SINGLE',
      '循环次数',
      'for (int i = 0; i < 3; i++) 会执行几次循环体？',
      ['2', '3', '4', '无限次'],
      'B',
      'i 依次为 0、1、2。',
      'EASY',
      '循环结构',
      '',
    ],
    [
      'demo-q13',
      'FILL',
      '坐标方向',
      'Scratch 中角色向右移动通常增加哪个坐标？',
      [],
      'x',
      '角色水平方向使用 x 坐标。',
      'MEDIUM',
      '事件与运动',
      '',
    ],
    [
      'demo-q14',
      'PROGRAMMING',
      '校园路线规划',
      '设计从教室到图书馆的最短路线并说明判断依据。',
      [],
      null,
      '分析各条路径长度，比较后给出最短路线。',
      'HARD',
      '算法设计',
      'cpp',
    ],
    [
      'demo-q15',
      'MULTIPLE',
      '数据类型',
      '下列哪些是 Python 常见数据类型？',
      ['int', 'str', 'list', 'folder'],
      ['A', 'B', 'C'],
      'folder 不是 Python 内置数据类型。',
      'MEDIUM',
      '基础语法',
      '',
    ],
  ] as const;

  for (const [
    id,
    type,
    title,
    content,
    options,
    answer,
    explanation,
    difficulty,
    knowledgePoint,
    editorKind,
  ] of questionDefinitions) {
    const rubric =
      type === 'PROGRAMMING'
        ? [
            { id: `${id}-logic`, label: '解题思路清晰', points: 4 },
            { id: `${id}-result`, label: '运行结果正确', points: 4 },
            { id: `${id}-style`, label: '表达与规范', points: 2 },
          ]
        : [];
    await prisma.question.upsert({
      create: {
        answer: JSON.stringify(answer),
        authorId: teacher.id,
        content,
        difficulty,
        editorKind,
        explanation,
        id,
        knowledgePoint,
        options: JSON.stringify(options),
        points: 10,
        rubric: JSON.stringify(rubric),
        tenantId: organization.id,
        title,
        type,
      },
      update: {
        answer: JSON.stringify(answer),
        content,
        difficulty,
        editorKind,
        explanation,
        knowledgePoint,
        options: JSON.stringify(options),
        points: 10,
        rubric: JSON.stringify(rubric),
        title,
        type,
      },
      where: { id },
    });
  }

  const categoryDefinitions = [
    ['cat-programming', '编程基础', null, 0],
    ['cat-python', 'Python', 'cat-programming', 0],
    ['cat-loop', '循环与分支', 'cat-python', 0],
    ['cat-function', '函数与递归', 'cat-python', 1],
    ['cat-scratch', '图形化编程', 'cat-programming', 1],
    ['cat-scratch-motion', '事件与运动', 'cat-scratch', 0],
    ['cat-cpp', 'C++ 算法', 'cat-programming', 2],
    ['cat-array', '数组与数据结构', 'cat-cpp', 0],
    ['cat-thinking', '计算思维', null, 1],
    ['cat-thinking-decompose', '问题拆解', 'cat-thinking', 0],
    ['cat-ai', '人工智能', null, 2],
    ['cat-sensor', '科技素养', null, 3],
  ] as const;
  for (const [id, name, parentId, sortOrder] of categoryDefinitions) {
    await prisma.questionCategory.upsert({
      create: {
        id,
        name,
        parentId,
        sortOrder,
        status: 'PUBLISHED',
      },
      update: {
        name,
        parentId,
        sortOrder,
        status: 'PUBLISHED',
      },
      where: { id },
    });
  }

  const packageDefinitions = [
    {
      categories: ['cat-loop', 'cat-function'],
      description: '围绕 Python 循环、函数和基础数据类型设计的阶梯练习。',
      examCategory: 'STEMA考试',
      id: 'demo-package-python',
      levels: ['初级', '中级'],
      subject: 'Python',
      title: 'Python 循环与函数练习包',
      workbooks: [
        [
          'demo-workbook-python-core',
          '循环基础练习册',
          ['demo-q1', 'demo-q2', 'demo-q3', 'demo-q15'],
        ],
        [
          'demo-workbook-python-function',
          '函数与递归练习册',
          ['demo-q4', 'demo-q1', 'demo-q15'],
        ],
        [
          'demo-workbook-python-draft',
          'Python 综合挑战（草稿）',
          ['demo-q2', 'demo-q4'],
          'DRAFT',
        ],
      ],
      year: 2026,
    },
    {
      categories: ['cat-scratch-motion'],
      description: '覆盖舞台、角色、坐标与作品创作的基础等级考试练习。',
      examCategory: '蓝桥等考',
      id: 'demo-package-scratch',
      levels: ['1级', '2级'],
      subject: 'Scratch',
      title: 'Scratch 等级考试一级练习包',
      workbooks: [
        [
          'demo-workbook-scratch-level',
          '等级考试真题练习册',
          ['demo-q5', 'demo-q6', 'demo-q13'],
        ],
      ],
      year: 2025,
    },
    {
      categories: ['cat-array', 'cat-function', 'cat-thinking-decompose'],
      description: '面向 STEMA 考试与算法训练的多级别 C++ 练习。',
      examCategory: 'STEMA考试',
      id: 'demo-package-cpp',
      levels: ['初级', '中级', '高级'],
      subject: 'C++',
      title: 'C++ 算法补充练习包',
      workbooks: [
        [
          'demo-workbook-cpp-array',
          '数组与循环补充练习册',
          ['demo-q7', 'demo-q8', 'demo-q12'],
        ],
        [
          'demo-workbook-cpp-algorithm',
          '算法综合练习册',
          ['demo-q9', 'demo-q14'],
        ],
      ],
      year: 2026,
    },
    {
      categories: ['cat-thinking-decompose', 'cat-ai', 'cat-sensor'],
      description: '用生活化问题训练问题拆解、人工智能和传感器认知。',
      examCategory: '蓝桥杯大赛青少组',
      id: 'demo-package-thinking',
      levels: ['初级', '中级'],
      subject: '计算思维',
      title: '计算思维与科技素养挑战包',
      workbooks: [
        [
          'demo-workbook-thinking',
          '问题拆解进阶练习册',
          ['demo-q9', 'demo-q10', 'demo-q11', 'demo-q14'],
        ],
      ],
      year: 2026,
    },
  ] as const;

  for (const definition of packageDefinitions) {
    await prisma.questionPackage.upsert({
      create: {
        authorId: teacher.id,
        categories: {
          create: definition.categories.map((categoryId) => ({ categoryId })),
        },
        description: definition.description,
        examCategory: definition.examCategory,
        id: definition.id,
        levels: {
          create: definition.levels.map((level, sortOrder) => ({
            level,
            sortOrder,
          })),
        },
        publishedAt: new Date(),
        status: 'PUBLISHED',
        subject: definition.subject,
        tenantId: organization.id,
        title: definition.title,
        year: definition.year,
      },
      update: {
        description: definition.description,
        examCategory: definition.examCategory,
        publishedAt: new Date(),
        status: 'PUBLISHED',
        subject: definition.subject,
        title: definition.title,
        year: definition.year,
      },
      where: { id: definition.id },
    });
    for (const [index, workbook] of definition.workbooks.entries()) {
      const [workbookId, title, questionIds, status = 'PUBLISHED'] = workbook;
      await prisma.practiceWorkbook.upsert({
        create: {
          authorId: teacher.id,
          description: `${title}，可逐题作答并记录每次练习进度。`,
          id: workbookId,
          packageId: definition.id,
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
          sortOrder: index,
          status,
          tenantId: organization.id,
          title,
        },
        update: {
          description: `${title}，可逐题作答并记录每次练习进度。`,
          packageId: definition.id,
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
          sortOrder: index,
          status,
          title,
        },
        where: { id: workbookId },
      });
      await prisma.practiceWorkbookItem.deleteMany({
        where: { workbookId },
      });
      await prisma.practiceWorkbookItem.createMany({
        data: questionIds.map((questionId, sortOrder) => ({
          questionId,
          sortOrder,
          tenantId: organization.id,
          workbookId,
        })),
      });
    }
  }

  const mainClass = await prisma.classGroup.findUniqueOrThrow({
    where: { id: 'demo-class-scratch' },
  });
  for (const student of students) {
    await prisma.questionPackageGrant.upsert({
      create: {
        allowExplanation: true,
        packageId: 'demo-package-python',
        targetId: student.id,
        targetType: 'STUDENT',
        teacherId: teacher.id,
        tenantId: organization.id,
      },
      update: { allowExplanation: true, status: 'ACTIVE' },
      where: {
        teacherId_packageId_targetType_targetId: {
          packageId: 'demo-package-python',
          targetId: student.id,
          targetType: 'STUDENT',
          teacherId: teacher.id,
        },
      },
    });
    for (const courseId of [
      'demo-course-python',
      'demo-course-scratch',
      'demo-course-level',
      'demo-course-stema',
    ]) {
      await prisma.courseGrant.upsert({
        create: {
          courseId: `${courseId}-course-1`,
          studentId: student.id,
          teacherId: teacher.id,
          tenantId: organization.id,
        },
        update: { status: 'ACTIVE' },
        where: {
          teacherId_studentId_courseId: {
            courseId: `${courseId}-course-1`,
            studentId: student.id,
            teacherId: teacher.id,
          },
        },
      });
    }
  }
  for (const packageId of ['demo-package-scratch', 'demo-package-cpp']) {
    await prisma.questionPackageGrant.upsert({
      create: {
        allowExplanation: true,
        packageId,
        targetId: mainClass.id,
        targetType: 'CLASS',
        teacherId: teacher.id,
        tenantId: organization.id,
      },
      update: { allowExplanation: true, status: 'ACTIVE' },
      where: {
        teacherId_packageId_targetType_targetId: {
          packageId,
          targetId: mainClass.id,
          targetType: 'CLASS',
          teacherId: teacher.id,
        },
      },
    });
  }

  const demoStudent = students[0];
  const demoPracticeQuestions = questionDefinitions.slice(0, 3);
  await prisma.practiceAttempt.create({
    data: {
      completedAt: new Date(),
      id: 'demo-practice-attempt',
      objectiveCorrect: 2,
      objectiveCount: 3,
      packageId: 'demo-package-python',
      questionSnapshot: JSON.stringify(
        demoPracticeQuestions.map((item) => ({
          answer: item[5],
          content: item[3],
          difficulty: item[7],
          editorKind: item[9],
          explanation: item[6],
          id: item[0],
          knowledgePoint: item[8],
          options: item[4],
          points: 10,
          title: item[2],
          type: item[1],
        })),
      ),
      score: 67,
      status: 'COMPLETED',
      studentId: demoStudent.id,
      tenantId: organization.id,
      workbookId: 'demo-workbook-python-core',
    },
  });
  await prisma.practiceAnswer.createMany({
    data: [
      {
        answer: JSON.stringify('B'),
        attemptId: 'demo-practice-attempt',
        correct: true,
        pointsEarned: 10,
        questionId: 'demo-q1',
        tenantId: organization.id,
      },
      {
        answer: JSON.stringify(true),
        attemptId: 'demo-practice-attempt',
        correct: true,
        pointsEarned: 10,
        questionId: 'demo-q2',
        tenantId: organization.id,
      },
      {
        answer: JSON.stringify('4'),
        attemptId: 'demo-practice-attempt',
        correct: false,
        pointsEarned: 0,
        questionId: 'demo-q3',
        tenantId: organization.id,
      },
    ],
  });

  const snapshotQuestions = questionDefinitions.slice(0, 5).map((item) => ({
    answer: item[5],
    content: item[3],
    explanation: item[6],
    id: item[0],
    options: item[4],
    points: 10,
    rubric:
      item[1] === 'PROGRAMMING'
        ? [
            { id: `${item[0]}-logic`, label: '解题思路清晰', points: 4 },
            { id: `${item[0]}-result`, label: '运行结果正确', points: 4 },
            { id: `${item[0]}-style`, label: '表达与规范', points: 2 },
          ]
        : [],
    title: item[2],
    type: item[1],
  }));

  const examDefinitions = [
    ['demo-exam-mock', 'Python 冒险模拟考', 'MOCK', 'PUBLISHED', 99, true],
    [
      'demo-exam-formal',
      'Scratch 阶段正式挑战',
      'TIMED',
      'PUBLISHED',
      1,
      false,
    ],
    ['demo-exam-draft', 'STEMA 计算思维热身卷', 'TIMED', 'DRAFT', 1, false],
  ] as const;
  for (const [id, title, mode, status, attempts, release] of examDefinitions) {
    await prisma.exam.upsert({
      create: {
        allowAnswerRelease: release,
        attempts,
        authorId: teacher.id,
        closeAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        durationMinutes: mode === 'MOCK' ? 30 : 45,
        id,
        instructions: '完成挑战后可以查看成绩，模拟考试允许多次练习。',
        kind: mode === 'MOCK' ? 'LEVEL' : 'CUSTOM',
        mode,
        openAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        questionCount: snapshotQuestions.length,
        questionSnapshot: JSON.stringify(snapshotQuestions),
        status,
        tenantId: organization.id,
        title,
      },
      update: {
        attempts,
        closeAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        questionCount: snapshotQuestions.length,
        questionSnapshot: JSON.stringify(snapshotQuestions),
        status,
        title,
      },
      where: { id },
    });
  }
  for (const examId of ['demo-exam-mock', 'demo-exam-formal']) {
    await prisma.examAssignment.deleteMany({ where: { examId } });
    await prisma.examAssignment.create({
      data: { classId: mainClass.id, examId, tenantId: organization.id },
    });
  }

  await prisma.project.upsert({
    create: {
      content: JSON.stringify({
        activeMode: 'code',
        sourceCode:
          'name = "演示学员"\nprint(f"你好，{name}！")\nfor i in range(3):\n    print("Python 探索", i + 1)',
        workspace: {},
      }),
      id: 'demo-project-student-python',
      kind: 'python',
      name: '我的 Python 问候程序',
      ownerId: demoStudent.id,
      tenantId: organization.id,
      revision: 3,
    },
    update: {},
    where: { id: 'demo-project-student-python' },
  });
  await prisma.project.upsert({
    create: {
      content: JSON.stringify({
        sb3Base64: createScratchDemoBase64(),
        schemaVersion: 1,
      }),
      id: 'demo-project-student-scratch',
      kind: 'scratch',
      name: '星芽的欢迎动画',
      ownerId: demoStudent.id,
      tenantId: organization.id,
      revision: 2,
    },
    update: {},
    where: { id: 'demo-project-student-scratch' },
  });
  for (const [id, kind, name, content] of [
    [
      'demo-project-teacher-cpp',
      'cpp',
      'C++ 数字火箭',
      {
        code: '#include <iostream>\nusing namespace std;\nint main(){ for(int i=1;i<=10;i++) cout << i << "\\n"; }',
        compilerArgs: '-O2 -std=c++17',
        executionArgs: '',
        stdin: '',
      },
    ],
    [
      'demo-project-teacher-scratch',
      'scratch',
      '教师 Scratch 示范',
      { sb3Base64: createScratchDemoBase64(), schemaVersion: 1 },
    ],
  ] as const) {
    await prisma.project.upsert({
      create: {
        content: JSON.stringify(content),
        id,
        kind,
        name,
        ownerId: teacher.id,
        tenantId: organization.id,
        revision: 1,
      },
      update: { content: JSON.stringify(content), name },
      where: { id },
    });
  }

  const attempt = await prisma.examAttempt.upsert({
    create: {
      answers: JSON.stringify({ 'demo-q1': 'B', 'demo-q2': true }),
      examId: 'demo-exam-mock',
      id: 'demo-attempt-review',
      score: 75,
      startedAt: new Date(Date.now() - 60 * 60 * 1000),
      status: 'SUBMITTED',
      studentId: demoStudent.id,
      submittedAt: new Date(Date.now() - 45 * 60 * 1000),
      tenantId: organization.id,
    },
    update: { status: 'SUBMITTED' },
    where: { id: 'demo-attempt-review' },
  });
  await prisma.submission.upsert({
    create: {
      attemptId: attempt.id,
      content: JSON.stringify({
        answer: '作品说明：角色左右移动并说出欢迎语。',
      }),
      id: 'demo-submission-pending',
      manualComment: '',
      maxScore: 10,
      projectId: 'demo-project-student-scratch',
      questionId: 'demo-q6',
      questionSnapshot: JSON.stringify({
        content: '制作角色左右移动并播放声音的作品。',
        rubric: [
          { id: 'move', label: '角色移动逻辑正确', points: 4 },
          { id: 'sound', label: '声音播放完成', points: 3 },
          { id: 'creative', label: '创意与完成度', points: 3 },
        ],
        title: '让角色动起来',
      }),
      questionTitle: '让角色动起来',
      status: 'PENDING',
      studentId: demoStudent.id,
      tenantId: organization.id,
    },
    update: {},
    where: { id: 'demo-submission-pending' },
  });
  await prisma.submission.upsert({
    create: {
      attemptId: attempt.id,
      content: JSON.stringify({ answer: '已完成循环输出。' }),
      id: 'demo-submission-graded',
      manualComment: '思路清楚，输出结果正确。',
      manualScore: 9,
      maxScore: 10,
      projectId: 'demo-project-student-python',
      questionId: 'demo-q4',
      questionSnapshot: JSON.stringify({
        content: '输出 1 到 10，每行一个数字。',
        rubric: [
          { id: 'logic', label: '循环思路正确', points: 5 },
          { id: 'result', label: '输出结果正确', points: 5 },
        ],
        title: '数字火箭',
      }),
      questionTitle: '数字火箭',
      status: 'GRADED',
      studentId: demoStudent.id,
      tenantId: organization.id,
    },
    update: {},
    where: { id: 'demo-submission-graded' },
  });

  await prisma.studentInvitation.upsert({
    create: {
      classId: mainClass.id,
      code: 'STUDENT-DEMO01',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      maxUses: 30,
      teacherId: teacher.id,
      tenantId: organization.id,
    },
    update: { status: 'ACTIVE' },
    where: { code: 'STUDENT-DEMO01' },
  });
  await prisma.studentInvitation.upsert({
    create: {
      classId: mainClass.id,
      code: 'STUDENT-EXPIRED',
      expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      maxUses: 10,
      status: 'EXPIRED',
      teacherId: teacher.id,
      tenantId: organization.id,
    },
    update: { status: 'EXPIRED' },
    where: { code: 'STUDENT-EXPIRED' },
  });

  const eventDefinitions = [
    [
      'demo-event-training-1',
      'TEACHER_TRAINING',
      '项目式教学课堂设计',
      '用任务驱动的方式组织编程课堂。',
      '王老师',
      2,
      'REGISTERED',
      35,
    ],
    [
      'demo-event-training-2',
      'TEACHER_TRAINING',
      'Python 教学案例拆解',
      '从真实案例中学习分层讲解方法。',
      '李老师',
      7,
      'COMPLETED',
      100,
    ],
    [
      'demo-event-research-1',
      'RESEARCH_ACTIVITY',
      '计算思维跨学科教研',
      '分享计算思维与数学课堂的结合实践。',
      '教研组',
      4,
      'REGISTERED',
      20,
    ],
    [
      'demo-event-research-2',
      'RESEARCH_ACTIVITY',
      'Scratch 游戏化教学圆桌',
      '交流游戏化任务设计与学生激励。',
      '陈老师',
      10,
      null,
      0,
    ],
  ] as const;
  for (const [
    id,
    kind,
    title,
    summary,
    speaker,
    days,
    enrollmentStatus,
    progress,
  ] of eventDefinitions) {
    const event = await prisma.teacherDevelopmentEvent.upsert({
      create: {
        description: `${summary} 活动包含案例分享、互动讨论和可直接用于课堂的示范资料。`,
        endAt: new Date(Date.now() + (days + 1) * 24 * 60 * 60 * 1000),
        id,
        kind,
        location:
          kind === 'RESEARCH_ACTIVITY' ? '线上教研会议室' : '教师成长中心 3F',
        materials: JSON.stringify([
          { label: '活动讲义', url: 'https://example.com/demo-handout' },
          { label: '课堂示例', url: 'https://example.com/demo-demo' },
        ]),
        publisherId: admin.id,
        speaker,
        startAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
        summary,
        title,
      },
      update: { summary, title },
      where: { id },
    });
    if (enrollmentStatus) {
      await prisma.trainingEnrollment.upsert({
        create: {
          completedAt:
            enrollmentStatus === 'COMPLETED'
              ? new Date(Date.now() - 24 * 60 * 60 * 1000)
              : null,
          eventId: event.id,
          progress,
          status: enrollmentStatus,
          teacherId: teacher.id,
          tenantId: organization.id,
        },
        update: { progress, status: enrollmentStatus },
        where: {
          teacherId_eventId: { eventId: event.id, teacherId: teacher.id },
        },
      });
    }
  }

  for (const [id, courseId] of [
    ['demo-progress-1', 'demo-course-python-course-1'],
    ['demo-progress-2', 'demo-course-scratch-course-1'],
  ]) {
    await prisma.courseProgress.upsert({
      create: {
        courseId,
        id,
        percent: 100,
        completedAt: new Date(),
        tenantId: organization.id,
        userId: demoStudent.id,
      },
      update: { percent: 100 },
      where: { id },
    });
  }

  console.log('Seed completed.');
  console.log('Teacher: 13800000001 / 123456');
  console.log('Student: 13800000002 / 123456');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
