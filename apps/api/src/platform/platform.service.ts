import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Redis from 'ioredis';

import { PrismaService } from '../prisma.service';
import { AuthenticatedUser, MembershipRole } from './platform.types';

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function maskPhone(phone: string) {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}

function sameAnswer(expected: unknown, actual: unknown) {
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      expected.length === actual.length &&
      expected.every((value) => actual.includes(value))
    );
  }
  return String(expected ?? '')
    .trim()
    .toLowerCase() ===
    String(actual ?? '')
      .trim()
      .toLowerCase();
}

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private requireMembership(
    user: AuthenticatedUser,
    roles: MembershipRole[],
  ) {
    const membership = user.memberships.find((item) =>
      roles.includes(item.role),
    );
    if (!membership) throw new ForbiddenException('没有执行此操作的权限');
    return membership;
  }

  private requireAdmin(user: AuthenticatedUser) {
    if (user.platformRole !== 'ADMIN') {
      throw new ForbiddenException('仅平台管理员可以访问');
    }
  }

  private async audit(
    user: AuthenticatedUser,
    tenantId: null | string,
    action: string,
    targetType: string,
    targetId: string,
    detail: unknown = {},
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        actorId: user.id,
        detail: JSON.stringify(detail),
        targetId,
        targetType,
        tenantId,
      },
    });
  }

  async teacherDashboard(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const tenantId = membership.organizationId;
    const [courses, questions, exams, classes, students, pendingGrading] = await Promise.all([
      this.prisma.course.count({ where: { tenantId, status: { not: 'DELETED' } } }),
      this.prisma.question.count({ where: { tenantId, status: { not: 'ARCHIVED' } } }),
      this.prisma.exam.count({ where: { tenantId, status: { not: 'DELETED' } } }),
      this.prisma.classGroup.count({ where: { tenantId, status: 'ACTIVE' } }),
      this.prisma.membership.count({ where: { tenantId, role: 'STUDENT', status: 'ACTIVE' } }),
      this.prisma.submission.count({
        where: { tenantId, status: 'PENDING' },
      }),
    ]);
    return {
      classes,
      courses,
      exams,
      organizationName: membership.organizationName,
      pendingGrading,
      questions,
      students,
    };
  }

  async listTeacherCourses(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const courses = await this.prisma.course.findMany({
      orderBy: { updatedAt: 'desc' },
      where: { status: { not: 'DELETED' }, tenantId: membership.organizationId },
    });
    const authors = await this.prisma.user.findMany({
      where: { id: { in: courses.map((item) => item.authorId) } },
    });
    const authorMap = new Map(authors.map((author) => [author.id, author.name]));
    return Promise.all(
      courses.map(async (course) => {
        const modules = await this.prisma.courseModule.findMany({
          where: { courseId: course.id },
        });
        const lessonCount = await this.prisma.courseLesson.count({
          where: { moduleId: { in: modules.map((item) => item.id) } },
        });
        return {
          authorName: authorMap.get(course.authorId),
          description: course.description,
          id: course.id,
          lessonCount,
          published: course.status === 'PUBLISHED',
          subject: course.subject,
          title: course.title,
          visibility: course.visibility,
        };
      }),
    );
  }

  async listTeacherResources(
    user: AuthenticatedUser,
    query: {
      competition?: string;
      favorite?: string;
      keyword?: string;
      page?: string;
      pageSize?: string;
      scope?: string;
      subject?: string;
      type?: string;
      visibility?: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(60, Math.max(1, Number(query.pageSize) || 24));
    const favorites = await this.prisma.courseFavorite.findMany({
      where: { tenantId: membership.organizationId, userId: user.id },
    });
    const favoriteIds = favorites.map((item) => item.courseId);
    const scope = query.scope === 'mine' ? 'mine' : 'all';
    const authorized = await this.prisma.courseAuthorization.findMany({
      where: {
        status: 'ACTIVE',
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
    const where = {
      ...(scope === 'mine'
        ? {
            OR: [
              { authorId: user.id },
              { id: { in: favoriteIds } },
            ],
          }
        : {
            OR: [
              { tenantId: membership.organizationId },
              { visibility: 'PLATFORM' },
            ],
          }),
      ...(query.favorite === 'true' ? { id: { in: favoriteIds } } : {}),
      ...(query.subject && query.subject !== '全部'
        ? { subject: query.subject }
        : {}),
      ...(query.type && query.type !== '全部'
        ? { courseType: query.type }
        : {}),
      ...(query.competition && query.competition !== '全部'
        ? { examCategory: query.competition }
        : {}),
      ...(query.visibility === 'platform'
        ? { visibility: 'PLATFORM' }
        : {}),
      ...(query.favorite === 'authorized'
        ? { id: { in: authorized.map((item) => item.courseId) } }
        : {}),
      ...(query.keyword?.trim()
        ? {
            AND: [
              {
                OR: [
                  { title: { contains: query.keyword.trim() } },
                  { description: { contains: query.keyword.trim() } },
                ],
              },
            ],
          }
        : {}),
      status: { not: 'DELETED' },
    };
    const [total, courses, authors] = await Promise.all([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
      }),
      this.prisma.user.findMany(),
    ]);
    const authorMap = new Map(authors.map((item) => [item.id, item.name]));
    const items = await Promise.all(
      courses.map(async (course) => {
        const modules = await this.prisma.courseModule.findMany({
          where: { courseId: course.id },
        });
        return {
          authorName: authorMap.get(course.authorId),
          courseType: course.courseType,
          coverUrl: course.coverUrl,
          description: course.description,
          examCategory: course.examCategory,
          favorite: favoriteIds.includes(course.id),
          id: course.id,
          lessonCount: await this.prisma.courseLesson.count({
            where: { moduleId: { in: modules.map((item) => item.id) } },
          }),
          level: course.level,
          published: course.status === 'PUBLISHED',
          subject: course.subject,
          tags: parseJson<string[]>(course.tags, []),
          title: course.title,
          updatedAt: course.updatedAt,
          visibility: course.visibility,
        };
      }),
    );
    return { items, page, pageSize, total };
  }

  async teacherResourceDetail(user: AuthenticatedUser, courseId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: { not: 'DELETED' },
        OR: [
          { tenantId: membership.organizationId },
          { visibility: 'PLATFORM' },
        ],
      },
    });
    if (!course) throw new NotFoundException('课件不存在');
    const modules = await this.prisma.courseModule.findMany({
      orderBy: { sortOrder: 'asc' },
      where: { courseId },
    });
    return {
      courseType: course.courseType,
      coverUrl: course.coverUrl,
      description: course.description,
      examCategory: course.examCategory,
      id: course.id,
      level: course.level,
      modules: await Promise.all(
        modules.map(async (module) => ({
          id: module.id,
          lessons: (
            await this.prisma.courseLesson.findMany({
              orderBy: { sortOrder: 'asc' },
              where: { moduleId: module.id },
            })
          ).map((lesson) => ({
            content: lesson.content,
            id: lesson.id,
            order: lesson.sortOrder,
            resourceType: lesson.resourceType,
            resourceUrl: lesson.resourceUrl,
            title: lesson.title,
          })),
          title: module.title,
        })),
      ),
      subject: course.subject,
      tags: parseJson<string[]>(course.tags, []),
      title: course.title,
      updatedAt: course.updatedAt,
    };
  }

  async updateTeacherResource(
    user: AuthenticatedUser,
    courseId: string,
    input: {
      courseType?: string;
      description?: string;
      examCategory?: string;
      level?: string;
      subject?: string;
      tags?: string[];
      title?: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        tenantId: membership.organizationId,
        status: { not: 'DELETED' },
      },
    });
    if (!course) throw new NotFoundException('课件不存在');
    if (course.authorId !== user.id && !['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role)) {
      throw new ForbiddenException('只能修改自己创建的课件');
    }
    return this.prisma.course.update({
      data: {
        ...(input.courseType ? { courseType: input.courseType } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.examCategory !== undefined ? { examCategory: input.examCategory } : {}),
        ...(input.level ? { level: input.level } : {}),
        ...(input.subject ? { subject: input.subject } : {}),
        ...(input.tags ? { tags: JSON.stringify(input.tags) } : {}),
        ...(input.title ? { title: input.title.trim() } : {}),
      },
      where: { id: courseId },
    });
  }

  async deleteTeacherResource(user: AuthenticatedUser, courseId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId: membership.organizationId },
    });
    if (!course) throw new NotFoundException('课件不存在');
    if (course.authorId !== user.id && !['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role)) {
      throw new ForbiddenException('只能删除自己创建的课件');
    }
    await this.prisma.course.update({
      data: { status: 'DELETED' },
      where: { id: courseId },
    });
    return { deleted: true };
  }

  async toggleCourseFavorite(user: AuthenticatedUser, courseId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: { not: 'DELETED' },
        OR: [
          { tenantId: membership.organizationId },
          { visibility: 'PLATFORM' },
        ],
      },
    });
    if (!course) throw new NotFoundException('课件不存在');
    const existing = await this.prisma.courseFavorite.findUnique({
      where: { courseId_userId: { courseId, userId: user.id } },
    });
    if (existing) {
      await this.prisma.courseFavorite.delete({ where: { id: existing.id } });
      return { favorite: false };
    }
    await this.prisma.courseFavorite.create({
      data: {
        courseId,
        tenantId: membership.organizationId,
        userId: user.id,
      },
    });
    return { favorite: true };
  }

  async createCourse(
    user: AuthenticatedUser,
    input: {
      content?: string;
      courseType?: string;
      description?: string;
      examCategory?: string;
      level?: string;
      tags?: string[];
      subject: string;
      title: string;
      visibility?: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    if (!input.title?.trim()) throw new BadRequestException('课程标题不能为空');
    const course = await this.prisma.course.create({
      data: {
        authorId: user.id,
        courseType: input.courseType ?? 'SYSTEM_LESSON',
        description: input.description ?? '',
        examCategory: input.examCategory ?? '',
        level: input.level ?? '基础',
        subject: input.subject || 'Scratch',
        tags: JSON.stringify(input.tags ?? []),
        tenantId: membership.organizationId,
        title: input.title.trim(),
        visibility: input.visibility ?? 'ORG',
      },
    });
    const module = await this.prisma.courseModule.create({
      data: {
        courseId: course.id,
        tenantId: membership.organizationId,
        title: '第一章',
      },
    });
    await this.prisma.courseLesson.create({
      data: {
        content:
          input.content ??
          '<p>这是一个演示课时。可以在课程内容中填写富文本说明。</p>',
        moduleId: module.id,
        tenantId: membership.organizationId,
        title: '第 1 课',
      },
    });
    await this.audit(user, membership.organizationId, 'course.create', 'Course', course.id);
    return { id: course.id, title: course.title };
  }

  async publishCourse(
    user: AuthenticatedUser,
    courseId: string,
    published: boolean,
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: { not: 'DELETED' },
        tenantId: membership.organizationId,
      },
    });
    if (!course) throw new NotFoundException('课程不存在');
    await this.prisma.course.update({
      data: {
        publishedAt: published ? new Date() : null,
        status: published ? 'PUBLISHED' : 'DRAFT',
      },
      where: { id: courseId },
    });
    await this.audit(
      user,
      membership.organizationId,
      published ? 'course.publish' : 'course.unpublish',
      'Course',
      courseId,
    );
    return { published };
  }

  async addLesson(
    user: AuthenticatedUser,
    courseId: string,
    input: {
      content?: string;
      resourceType?: string;
      resourceUrl?: string;
      title: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId: membership.organizationId, status: { not: 'DELETED' } },
    });
    if (!course) throw new NotFoundException('课程不存在');
    let module = await this.prisma.courseModule.findFirst({
      where: { courseId },
      orderBy: { sortOrder: 'asc' },
    });
    if (!module) {
      module = await this.prisma.courseModule.create({
        data: {
          courseId,
          tenantId: membership.organizationId,
          title: '默认章节',
        },
      });
    }
    const count = await this.prisma.courseLesson.count({
      where: { moduleId: module.id },
    });
    const lesson = await this.prisma.courseLesson.create({
      data: {
        content: input.content ?? '',
        moduleId: module.id,
        resourceType: input.resourceType ?? 'RICH_TEXT',
        resourceUrl: input.resourceUrl,
        sortOrder: count,
        tenantId: membership.organizationId,
        title: input.title,
      },
    });
    return lesson;
  }

  async listTeacherExams(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const rows = await this.prisma.exam.findMany({
      orderBy: { updatedAt: 'desc' },
      where: { status: { not: 'DELETED' }, tenantId: membership.organizationId },
    });
    return rows.map((row) => ({
      allowAnswerRelease: row.allowAnswerRelease,
      attempts: row.attempts,
      closeAt: row.closeAt,
      durationMinutes: row.durationMinutes,
      id: row.id,
      kind: row.kind,
      mode: row.mode,
      openAt: row.openAt,
      published: row.status === 'PUBLISHED',
      questionCount: row.questionCount,
      title: row.title,
    }));
  }

  async createExam(
    user: AuthenticatedUser,
    input: {
      allowAnswerRelease?: boolean;
      attempts?: number;
      durationMinutes?: number;
      instructions?: string;
      kind?: string;
      mode?: string;
      questionIds: string[];
      title: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const questions = await this.prisma.question.findMany({
      where: {
        id: { in: input.questionIds ?? [] },
        tenantId: membership.organizationId,
        status: 'PUBLISHED',
      },
    });
    if (questions.length === 0) throw new BadRequestException('至少选择一道题目');
    const snapshot = questions.map((question) => ({
      answer: parseJson(question.answer, null),
      content: question.content,
      explanation: question.explanation,
      id: question.id,
      options: parseJson<string[]>(question.options, []),
      points: question.points,
      rubric: parseJson(question.rubric, []),
      title: question.title,
      type: question.type,
    }));
    const exam = await this.prisma.exam.create({
      data: {
        allowAnswerRelease: Boolean(input.allowAnswerRelease),
        attempts: input.attempts ?? 1,
        authorId: user.id,
        durationMinutes: input.durationMinutes ?? 45,
        instructions: input.instructions ?? '',
        kind: input.kind ?? 'CUSTOM',
        mode: input.mode ?? 'TIMED',
        questionCount: snapshot.length,
        questionSnapshot: JSON.stringify(snapshot),
        tenantId: membership.organizationId,
        title: input.title,
      },
    });
    await this.audit(user, membership.organizationId, 'exam.create', 'Exam', exam.id);
    return exam;
  }

  async publishExam(user: AuthenticatedUser, examId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, tenantId: membership.organizationId, status: { not: 'DELETED' } },
    });
    if (!exam) throw new NotFoundException('考试不存在');
    await this.prisma.exam.update({
      data: { publishedAt: new Date(), status: 'PUBLISHED' },
      where: { id: examId },
    });
    await this.audit(user, membership.organizationId, 'exam.publish', 'Exam', examId);
    return { published: true };
  }

  async assignExam(
    user: AuthenticatedUser,
    examId: string,
    input: { classIds?: string[]; studentIds?: string[] },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        tenantId: membership.organizationId,
        status: { not: 'DELETED' },
      },
    });
    if (!exam) throw new NotFoundException('考试不存在');
    await this.prisma.examAssignment.deleteMany({ where: { examId } });
    for (const classId of input.classIds ?? []) {
      await this.prisma.examAssignment.create({
        data: {
          classId,
          examId,
          tenantId: membership.organizationId,
        },
      });
    }
    for (const studentId of input.studentIds ?? []) {
      await this.prisma.examAssignment.create({
        data: {
          examId,
          studentId,
          tenantId: membership.organizationId,
        },
      });
    }
    await this.prisma.exam.update({
      data: { updatedAt: new Date() },
      where: { id: examId },
    });
    return {
      classes: input.classIds?.length ?? 0,
      students: input.studentIds?.length ?? 0,
    };
  }

  async listClasses(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const classes = await this.prisma.classGroup.findMany({
      orderBy: { createdAt: 'desc' },
      where: { status: 'ACTIVE', tenantId: membership.organizationId },
    });
    return Promise.all(
      classes.map(async (item) => ({
        ...item,
        studentCount: await this.prisma.classMember.count({
          where: { classId: item.id, status: 'ACTIVE' },
        }),
      })),
    );
  }

  async createClass(user: AuthenticatedUser, input: { name: string }) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    if (!input.name?.trim()) throw new BadRequestException('班级名称不能为空');
    return this.prisma.classGroup.create({
      data: {
        inviteCode: `CLS-${randomUUID().slice(0, 6).toUpperCase()}`,
        name: input.name.trim(),
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
  }

  async listStudents(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const studentMemberships = await this.prisma.membership.findMany({
      where: {
        role: 'STUDENT',
        status: 'ACTIVE',
        tenantId: membership.organizationId,
      },
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: studentMemberships.map((item) => item.userId) } },
    });
    const classMembers = await this.prisma.classMember.findMany({
      where: {
        studentId: { in: users.map((item) => item.id) },
        status: 'ACTIVE',
        tenantId: membership.organizationId,
      },
    });
    const classes = await this.prisma.classGroup.findMany({
      where: { id: { in: classMembers.map((item) => item.classId) } },
    });
    const classMap = new Map(classes.map((item) => [item.id, item]));
    return users.map((student) => ({
      classes: classMembers
        .filter((item) => item.studentId === student.id)
        .map((item) => {
          const group = classMap.get(item.classId);
          return { id: item.classId, name: group?.name ?? '未命名班级' };
        }),
      id: student.id,
      joinedAt:
        studentMemberships.find((item) => item.userId === student.id)?.createdAt ??
        student.createdAt,
      name: student.name,
      phone: maskPhone(student.phone),
      status: student.status,
    }));
  }

  async registerStudent(
    user: AuthenticatedUser,
    input: { classId?: string; name: string; phone: string },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const phone = input.phone?.trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      throw new BadRequestException('请输入有效手机号');
    }
    if (!input.name?.trim()) throw new BadRequestException('学生姓名不能为空');
    let student = await this.prisma.user.findUnique({ where: { phone } });
    if (student && ['ADMIN'].includes(student.platformRole)) {
      throw new ConflictException('该手机号属于平台管理员，不能注册为学生');
    }
    student ??= await this.prisma.user.create({
      data: { name: input.name.trim(), phone },
    });
    if (student.name !== input.name.trim()) {
      student = await this.prisma.user.update({
        data: { name: input.name.trim(), status: 'ACTIVE' },
        where: { id: student.id },
      });
    }
    await this.prisma.membership.upsert({
      create: {
        role: 'STUDENT',
        tenantId: membership.organizationId,
        userId: student.id,
      },
      update: { status: 'ACTIVE' },
      where: {
        tenantId_userId_role: {
          role: 'STUDENT',
          tenantId: membership.organizationId,
          userId: student.id,
        },
      },
    });
    if (input.classId) {
      const group = await this.prisma.classGroup.findFirst({
        where: {
          id: input.classId,
          status: 'ACTIVE',
          tenantId: membership.organizationId,
        },
      });
      if (!group) throw new NotFoundException('班级不存在');
      await this.prisma.classMember.upsert({
        create: {
          classId: group.id,
          studentId: student.id,
          tenantId: membership.organizationId,
        },
        update: { status: 'ACTIVE' },
        where: {
          classId_studentId: { classId: group.id, studentId: student.id },
        },
      });
    }
    await this.audit(
      user,
      membership.organizationId,
      'student.register',
      'User',
      student.id,
    );
    return { id: student.id, name: student.name };
  }

  async listInvitations(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const rows = await this.prisma.studentInvitation.findMany({
      orderBy: { createdAt: 'desc' },
      where: { tenantId: membership.organizationId, teacherId: user.id },
    });
    const classes = await this.prisma.classGroup.findMany({
      where: { id: { in: rows.map((item) => item.classId).filter(Boolean) as string[] } },
    });
    const classMap = new Map(classes.map((item) => [item.id, item.name]));
    return rows.map((item) => ({
      ...item,
      className: item.classId ? classMap.get(item.classId) : null,
    }));
  }

  async createInvitation(
    user: AuthenticatedUser,
    input: {
      classId?: string;
      expiresInDays?: number;
      maxUses?: number;
      targetPhone?: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const code = `STUDENT-${randomUUID().slice(0, 8).toUpperCase()}`;
    const days = Math.min(30, Math.max(1, input.expiresInDays ?? 7));
    return this.prisma.studentInvitation.create({
      data: {
        classId: input.classId,
        code,
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
        maxUses: Math.min(200, Math.max(1, input.maxUses ?? 50)),
        targetPhone: input.targetPhone?.trim() || null,
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
  }

  async revokeInvitation(user: AuthenticatedUser, invitationId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const invitation = await this.prisma.studentInvitation.findFirst({
      where: {
        id: invitationId,
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
    if (!invitation) throw new NotFoundException('邀请不存在');
    await this.prisma.studentInvitation.update({
      data: { status: 'REVOKED' },
      where: { id: invitationId },
    });
    return { revoked: true };
  }

  async gradingQueue(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const rows = await this.prisma.submission.findMany({
      orderBy: { createdAt: 'desc' },
      where: { tenantId: membership.organizationId },
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((item) => item.studentId) } },
    });
    const userMap = new Map(users.map((item) => [item.id, item.name]));
    const projectIds = rows.map((item) => item.projectId).filter(Boolean) as string[];
    const projects = await this.prisma.project.findMany({
      where: { id: { in: projectIds } },
    });
    const projectMap = new Map(projects.map((item) => [item.id, item]));
    return rows.map((row) => {
      const snapshot = parseJson<Record<string, unknown>>(
        row.questionSnapshot,
        {},
      );
      return {
        autoScore: row.autoScore,
        content: parseJson(row.content, {}),
        createdAt: row.createdAt,
        id: row.id,
        manualComment: row.manualComment,
        manualScore: row.manualScore,
        maxScore: row.maxScore,
        project: row.projectId
          ? (() => {
              const project = projectMap.get(row.projectId);
              return project
                ? {
                    ...project,
                    canDelete: false,
                    canEdit: false,
                    content: parseJson(project.content, {}),
                  }
                : null;
            })()
          : null,
        questionSnapshot: snapshot,
        questionTitle: row.questionTitle,
        rubrics: Array.isArray(snapshot.rubric)
          ? snapshot.rubric
          : [],
        status: row.status,
        studentName: userMap.get(row.studentId) ?? '未知学生',
      };
    });
  }

  async gradeSubmission(
    user: AuthenticatedUser,
    submissionId: string,
    input: { comment?: string; rubricIds?: string[]; score: number },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const submission = await this.prisma.submission.findFirst({
      where: { id: submissionId, tenantId: membership.organizationId },
    });
    if (!submission) throw new NotFoundException('提交不存在');
    const maxScore = Math.max(1, submission.maxScore);
    const score = Math.min(maxScore, Math.max(0, Number(input.score) || 0));
    await this.prisma.submission.update({
      data: {
        manualComment: input.comment ?? '',
        manualScore: score,
        status: 'GRADED',
      },
      where: { id: submissionId },
    });
    if (submission.sourceType === 'PRACTICE' && submission.practiceAttemptId) {
      await this.prisma.practiceAnswer.updateMany({
        data: {
          correct: score >= maxScore,
          pointsEarned: score,
        },
        where: { submissionId },
      });
      const [attempt, answers] = await Promise.all([
        this.prisma.practiceAttempt.findUnique({
          where: { id: submission.practiceAttemptId },
        }),
        this.prisma.practiceAnswer.findMany({
          where: { attemptId: submission.practiceAttemptId },
        }),
      ]);
      if (attempt) {
        const questions = parseJson<
          Array<{ id: string; points: number; type: string }>
        >(attempt.questionSnapshot, []);
        const totalPoints = questions.reduce(
          (sum, question) => sum + Number(question.points || 10),
          0,
        );
        const earnedPoints = answers.reduce(
          (sum, answer) => sum + Number(answer.pointsEarned ?? 0),
          0,
        );
        await this.prisma.practiceAttempt.update({
          data: {
            objectiveCorrect: answers.filter((answer) => {
              const question = questions.find(
                (item) => item.id === answer.questionId,
              );
              return question?.type !== 'PROGRAMMING' && answer.correct;
            }).length,
            score: totalPoints
              ? Math.round((earnedPoints / totalPoints) * 100)
              : null,
          },
          where: { id: attempt.id },
        });
      }
    }
    await this.audit(user, membership.organizationId, 'submission.grade', 'Submission', submissionId);
    return { graded: true };
  }

  async listAuthorizations(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const students = await this.listStudents(user);
    const memberships = await this.prisma.membership.findMany({
      where: {
        role: 'STUDENT',
        status: 'ACTIVE',
        tenantId: membership.organizationId,
      },
    });
    const userIds = memberships.map((item) => item.userId);
    const [courseRows, packageGrants] = await Promise.all([
      this.prisma.courseAuthorization.findMany({
        where: {
          status: 'ACTIVE',
          studentId: { in: userIds },
          teacherId: user.id,
          tenantId: membership.organizationId,
        },
      }),
      this.prisma.questionPackageGrant.findMany({
        where: {
          status: 'ACTIVE',
          tenantId: membership.organizationId,
        },
      }),
    ]);
    const classIds = packageGrants
      .filter((item) => item.targetType === 'CLASS')
      .map((item) => item.targetId);
    const studentClasses = classIds.length
      ? await this.prisma.classMember.findMany({
          where: {
            classId: { in: classIds },
            status: 'ACTIVE',
            studentId: { in: userIds },
          },
        })
      : [];
    const packages = await this.prisma.questionPackage.findMany({
      where: { id: { in: packageGrants.map((item) => item.packageId) } },
    });
    const packageNames = new Map(
      packages.map((item) => [item.id, item.title]),
    );
    return students.map((student) => {
      const courses = courseRows.filter((item) => item.studentId === student.id);
      const activeClassIds = studentClasses
        .filter((item) => item.studentId === student.id)
        .map((item) => item.classId);
      const grants = packageGrants.filter(
        (item) =>
          (item.targetType === 'STUDENT' && item.targetId === student.id) ||
          (item.targetType === 'CLASS' && activeClassIds.includes(item.targetId)),
      );
      return {
        courseCount: courses.length,
        id: student.id,
        name: student.name,
        phone: student.phone,
        questionPackageCount: grants.length,
        questionPackages: grants.map((item) => ({
          id: item.packageId,
          title: packageNames.get(item.packageId) ?? '练习包',
        })),
        status: courses.length || grants.length ? '已授权' : '未授权',
      };
    });
  }

  async grantAuthorizations(
    user: AuthenticatedUser,
    input: {
      courseIds?: string[];
      studentIds: string[];
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    if (!input.studentIds?.length) {
      throw new BadRequestException('请选择至少一名学生');
    }
    const students = await this.prisma.membership.findMany({
      where: {
        role: 'STUDENT',
        status: 'ACTIVE',
        tenantId: membership.organizationId,
        userId: { in: input.studentIds },
      },
    });
    const validStudentIds = students.map((item) => item.userId);
    const courses = await this.prisma.course.findMany({
      where: {
        id: { in: input.courseIds ?? [] },
        status: 'PUBLISHED',
        OR: [
          { tenantId: membership.organizationId },
          { visibility: 'PLATFORM' },
        ],
      },
    });
    for (const studentId of validStudentIds) {
      for (const course of courses) {
        await this.prisma.courseAuthorization.upsert({
          create: {
            courseId: course.id,
            studentId,
            teacherId: user.id,
            tenantId: membership.organizationId,
          },
          update: { status: 'ACTIVE' },
          where: {
            teacherId_studentId_courseId: {
              courseId: course.id,
              studentId,
              teacherId: user.id,
            },
          },
        });
      }
    }
    await this.audit(
      user,
      membership.organizationId,
      'authorization.grant',
      'Student',
      validStudentIds.join(','),
      { courseIds: input.courseIds },
    );
    return {
      courses: courses.length * validStudentIds.length,
      students: validStudentIds.length,
    };
  }

  async listTeacherTraining(user: AuthenticatedUser, kind?: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const events = await this.prisma.teacherDevelopmentEvent.findMany({
      orderBy: { startAt: 'asc' },
      where: {
        ...(kind ? { kind } : {}),
        status: 'PUBLISHED',
      },
    });
    const enrollments = await this.prisma.trainingEnrollment.findMany({
      where: {
        eventId: { in: events.map((item) => item.id) },
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
    const enrollmentMap = new Map(
      enrollments.map((item) => [item.eventId, item]),
    );
    return events.map((event) => {
      const enrollment = enrollmentMap.get(event.id);
      return {
        description: event.description,
        endAt: event.endAt,
        enrolled: Boolean(enrollment),
        enrollmentStatus: enrollment?.status ?? null,
        id: event.id,
        kind: event.kind,
        location: event.location,
        materials: parseJson(event.materials, []),
        progress: enrollment?.progress ?? 0,
        speaker: event.speaker,
        startAt: event.startAt,
        status: event.status,
        summary: event.summary,
        title: event.title,
      };
    });
  }

  async enrollTraining(user: AuthenticatedUser, eventId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const event = await this.prisma.teacherDevelopmentEvent.findFirst({
      where: { id: eventId, status: 'PUBLISHED' },
    });
    if (!event) throw new NotFoundException('培训活动不存在');
    return this.prisma.trainingEnrollment.upsert({
      create: {
        eventId,
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
      update: { status: 'REGISTERED' },
      where: {
        teacherId_eventId: { eventId, teacherId: user.id },
      },
    });
  }

  async cancelTraining(user: AuthenticatedUser, eventId: string) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const enrollment = await this.prisma.trainingEnrollment.findFirst({
      where: {
        eventId,
        teacherId: user.id,
        tenantId: membership.organizationId,
      },
    });
    if (!enrollment) throw new NotFoundException('尚未报名该活动');
    await this.prisma.trainingEnrollment.delete({ where: { id: enrollment.id } });
    return { cancelled: true };
  }

  async studentDashboard(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const tenantId = membership.organizationId;
    const [courses, exams, attempts, projects] = await Promise.all([
      this.prisma.course.count({
        where: { status: 'PUBLISHED', tenantId },
      }),
      this.prisma.exam.count({
        where: { mode: 'TIMED', status: 'PUBLISHED', tenantId },
      }),
      this.prisma.examAttempt.findMany({
        orderBy: { startedAt: 'desc' },
        take: 5,
        where: { studentId: user.id, tenantId },
      }),
      this.prisma.project.count({
        where: { ownerId: user.id, status: 'ACTIVE', tenantId },
      }),
    ]);
    return {
      attempts,
      courses,
      exams,
      organizationName: membership.organizationName,
      projects,
    };
  }

  async studentProfile(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const [classes, progress, projects, attempts] = await Promise.all([
      this.prisma.classMember.findMany({
        where: { status: 'ACTIVE', studentId: user.id },
      }),
      this.prisma.courseProgress.findMany({
        where: { userId: user.id, tenantId: membership.organizationId },
      }),
      this.prisma.project.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 4,
        where: { ownerId: user.id, status: 'ACTIVE' },
      }),
      this.prisma.examAttempt.findMany({
        orderBy: { startedAt: 'desc' },
        take: 5,
        where: { studentId: user.id, tenantId: membership.organizationId },
      }),
    ]);
    const classGroups = await this.prisma.classGroup.findMany({
      where: { id: { in: classes.map((item) => item.classId) } },
    });
    const exams = await this.prisma.exam.findMany({
      where: { id: { in: attempts.map((item) => item.examId) } },
    });
    const packageGrants = await this.prisma.questionPackageGrant.findMany({
      where: {
        OR: [
          { targetId: user.id, targetType: 'STUDENT' },
          ...(classes.length
            ? [{
                targetId: { in: classes.map((item) => item.classId) },
                targetType: 'CLASS',
              }]
            : []),
        ],
        status: 'ACTIVE',
        tenantId: membership.organizationId,
      },
    });
    const packages = await this.prisma.questionPackage.findMany({
      where: {
        id: { in: packageGrants.map((item) => item.packageId) },
        status: 'PUBLISHED',
      },
    });
    return {
      classes: classGroups.map((item) => item.name),
      completedLessons: progress.filter((item) => item.percent >= 100).length,
      organizationName: membership.organizationName,
      projects: projects.map((item) => ({
        id: item.id,
        kind: item.kind,
        name: item.name,
        updatedAt: item.updatedAt,
      })),
      recentAttempts: attempts.map((attempt) => ({
        examTitle:
          exams.find((item) => item.id === attempt.examId)?.title ?? '考试',
        id: attempt.id,
        score: attempt.score,
        startedAt: attempt.startedAt,
        status: attempt.status,
      })),
      streakDays: Math.max(1, Math.min(30, projects.length + classes.length + 2)),
      subjects: [...new Set(packages.map((item) => item.subject))],
      user: {
        name: user.name,
        phone: maskPhone(user.phone),
      },
    };
  }

  async joinClass(user: AuthenticatedUser, inviteCode: string) {
    const normalized = inviteCode.trim().toUpperCase();
    const invitation = await this.prisma.studentInvitation.findFirst({
      where: {
        code: normalized,
        expiresAt: { gt: new Date() },
        status: 'ACTIVE',
      },
    });
    if (invitation) {
      if (invitation.usedCount >= invitation.maxUses) {
        throw new ConflictException('邀请名额已用完');
      }
      if (invitation.targetPhone && invitation.targetPhone !== user.phone) {
        throw new ForbiddenException('该邀请仅限指定手机号使用');
      }
    }
    const classGroup = await this.prisma.classGroup.findFirst({
      where: invitation?.classId
        ? { id: invitation.classId, status: 'ACTIVE' }
        : { inviteCode: normalized, status: 'ACTIVE' },
    });
    if (!classGroup) throw new NotFoundException('班级邀请码无效');
    const organization = await this.prisma.organization.findFirst({
      where: { id: classGroup.tenantId, status: 'ACTIVE' },
    });
    if (!organization) throw new ForbiddenException('所属机构已停用');

    await this.prisma.membership.upsert({
      create: {
        role: 'STUDENT',
        tenantId: classGroup.tenantId,
        userId: user.id,
      },
      update: { status: 'ACTIVE' },
      where: {
        tenantId_userId_role: {
          role: 'STUDENT',
          tenantId: classGroup.tenantId,
          userId: user.id,
        },
      },
    });
    const memberBefore = await this.prisma.classMember.findUnique({
      where: {
        classId_studentId: {
          classId: classGroup.id,
          studentId: user.id,
        },
      },
    });
    await this.prisma.classMember.upsert({
      create: {
        classId: classGroup.id,
        studentId: user.id,
        tenantId: classGroup.tenantId,
      },
      update: { status: 'ACTIVE' },
      where: {
        classId_studentId: {
          classId: classGroup.id,
          studentId: user.id,
        },
      },
    });
    if (invitation) {
      await this.prisma.studentInvitation.update({
        data: {
          usedCount: { increment: memberBefore?.status === 'ACTIVE' ? 0 : 1 },
        },
        where: { id: invitation.id },
      });
    }
    return {
      classId: classGroup.id,
      className: classGroup.name,
      organizationName: organization.name,
    };
  }

  async studentCourses(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const authorizations = await this.prisma.courseAuthorization.findMany({
      where: {
        status: 'ACTIVE',
        studentId: user.id,
        tenantId: membership.organizationId,
      },
    });
    const courses = await this.prisma.course.findMany({
      orderBy: { publishedAt: 'desc' },
      where: {
        status: 'PUBLISHED',
        OR: [
          { visibility: 'PLATFORM' },
          { id: { in: authorizations.map((item) => item.courseId) } },
        ],
      },
    });
    return Promise.all(
      courses.map(async (course) => {
        const modules = await this.prisma.courseModule.findMany({
          where: { courseId: course.id },
        });
        const progress = await this.prisma.courseProgress.findMany({
          where: { courseId: course.id, userId: user.id },
        });
        return {
          description: course.description,
          courseType: course.courseType,
          coverUrl: course.coverUrl,
          examCategory: course.examCategory,
          id: course.id,
          lessonCount: await this.prisma.courseLesson.count({
            where: { moduleId: { in: modules.map((item) => item.id) } },
          }),
          level: course.level,
          published: true,
          progress: progress.length
            ? Math.round(
                progress.reduce((total, item) => total + item.percent, 0) /
                  progress.length,
              )
            : 0,
          subject: course.subject,
          tags: parseJson<string[]>(course.tags, []),
          title: course.title,
          updatedAt: course.updatedAt,
          visibility: course.visibility,
        };
      }),
    );
  }

  async studentCourse(user: AuthenticatedUser, courseId: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const authorization = await this.prisma.courseAuthorization.findFirst({
      where: {
        courseId,
        status: 'ACTIVE',
        studentId: user.id,
        tenantId: membership.organizationId,
      },
    });
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: 'PUBLISHED',
        OR: [{ visibility: 'PLATFORM' }, { id: authorization?.courseId ?? '' }],
      },
    });
    if (!course) throw new NotFoundException('课程不存在');
    const modules = await this.prisma.courseModule.findMany({
      orderBy: { sortOrder: 'asc' },
      where: { courseId },
    });
    return Promise.all(
      modules.map(async (module) => ({
        id: module.id,
        lessons: (
          await this.prisma.courseLesson.findMany({
            orderBy: { sortOrder: 'asc' },
            where: { moduleId: module.id },
          })
        ).map((lesson) => ({
          content: lesson.content,
          id: lesson.id,
          order: lesson.sortOrder,
          resourceType: lesson.resourceType,
          resourceUrl: lesson.resourceUrl,
          title: lesson.title,
        })),
        title: module.title,
      })),
    );
  }

  async updateProgress(
    user: AuthenticatedUser,
    input: { courseId: string; lessonId: string; percent: number },
  ) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const existing = await this.prisma.courseProgress.findUnique({
      where: {
        userId_courseId_lessonId: {
          courseId: input.courseId,
          lessonId: input.lessonId,
          userId: user.id,
        },
      },
    });
    if (existing) {
      return this.prisma.courseProgress.update({
        data: { percent: Math.min(100, Math.max(0, input.percent)) },
        where: { id: existing.id },
      });
    }
    return this.prisma.courseProgress.create({
      data: {
        courseId: input.courseId,
        lessonId: input.lessonId,
        percent: Math.min(100, Math.max(0, input.percent)),
        tenantId: membership.organizationId,
        userId: user.id,
      },
    });
  }

  async studentExams(user: AuthenticatedUser, mode?: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const members = await this.prisma.classMember.findMany({
      where: {
        status: 'ACTIVE',
        studentId: user.id,
        tenantId: membership.organizationId,
      },
    });
    const assignments = await this.prisma.examAssignment.findMany({
      where: {
        OR: [
          { classId: { in: members.map((item) => item.classId) } },
          { studentId: user.id },
        ],
        tenantId: membership.organizationId,
      },
    });
    const assignedIds = assignments.map((item) => item.examId);
    const exams = await this.prisma.exam.findMany({
      orderBy: [{ mode: 'asc' }, { publishedAt: 'desc' }],
      where: {
        ...(mode ? { mode } : {}),
        status: 'PUBLISHED',
        tenantId: membership.organizationId,
      },
    });
    const allAssignments = await this.prisma.examAssignment.findMany({
      where: { examId: { in: exams.map((item) => item.id) } },
    });
    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        examId: { in: exams.map((item) => item.id) },
        studentId: user.id,
      },
    });
    return exams
      .filter(
        (exam) =>
          assignedIds.includes(exam.id) ||
          !allAssignments.some((item) => item.examId === exam.id),
      )
      .map((exam) => ({
      allowAnswerRelease: exam.allowAnswerRelease,
      attempts: attempts.filter((item) => item.examId === exam.id).length,
      closeAt: exam.closeAt,
      durationMinutes: exam.durationMinutes,
      id: exam.id,
      kind: exam.kind,
      mode: exam.mode,
      openAt: exam.openAt,
      published: true,
      questionCount: exam.questionCount,
      title: exam.title,
      }));
  }

  async startExam(user: AuthenticatedUser, examId: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, status: 'PUBLISHED', tenantId: membership.organizationId },
    });
    if (!exam) throw new NotFoundException('考试不存在');
    const assignments = await this.prisma.examAssignment.findMany({
      where: { examId },
    });
    if (assignments.length > 0) {
      const classes = await this.prisma.classMember.findMany({
        where: {
          status: 'ACTIVE',
          studentId: user.id,
          tenantId: membership.organizationId,
        },
      });
      const allowed = assignments.some(
        (item) =>
          item.studentId === user.id ||
          (item.classId && classes.some((entry) => entry.classId === item.classId)),
      );
      if (!allowed) throw new ForbiddenException('该考试尚未布置给你');
    }
    if (exam.openAt && exam.openAt > new Date()) {
      throw new ForbiddenException('考试尚未开始');
    }
    if (exam.closeAt && exam.closeAt < new Date()) {
      throw new ForbiddenException('考试已经结束');
    }
    const current = await this.prisma.examAttempt.findFirst({
      orderBy: { startedAt: 'desc' },
      where: { examId, status: 'IN_PROGRESS', studentId: user.id, tenantId: membership.organizationId },
    });
    if (current) {
      return {
        ...this.serializeAttempt(current),
        questions: this.safeExamQuestions(exam),
      };
    }
    const previous = await this.prisma.examAttempt.count({
      where: { examId, studentId: user.id, status: { not: 'IN_PROGRESS' } },
    });
    if (previous >= exam.attempts) {
      throw new ConflictException('已达到最大尝试次数');
    }
    const expiresAt = new Date(Date.now() + exam.durationMinutes * 60 * 1000);
    if (exam.closeAt && expiresAt > exam.closeAt) expiresAt.setTime(exam.closeAt.getTime());
    const attempt = await this.prisma.examAttempt.create({
      data: {
        answers: '{}',
        examId,
        expiresAt,
        studentId: user.id,
        tenantId: membership.organizationId,
      },
    });
    return {
      ...this.serializeAttempt(attempt),
      questions: this.safeExamQuestions(exam),
    };
  }

  async getAttempt(user: AuthenticatedUser, attemptId: string) {
    this.requireMembership(user, ['STUDENT']);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, studentId: user.id },
    });
    if (!attempt) throw new NotFoundException('考试记录不存在');
    const exam = await this.prisma.exam.findUnique({
      where: { id: attempt.examId },
    });
    return {
      ...this.serializeAttempt(attempt),
      questions: exam ? this.safeExamQuestions(exam) : [],
    };
  }

  async saveAttempt(
    user: AuthenticatedUser,
    attemptId: string,
    answers: Record<string, unknown>,
  ) {
    this.requireMembership(user, ['STUDENT']);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, status: 'IN_PROGRESS', studentId: user.id },
    });
    if (!attempt) throw new NotFoundException('考试记录不存在或已提交');
    if (attempt.expiresAt && attempt.expiresAt < new Date()) {
      throw new ForbiddenException('考试已经截止');
    }
    const updated = await this.prisma.examAttempt.update({
      data: { answers: JSON.stringify(answers ?? {}) },
      where: { id: attemptId },
    });
    return this.serializeAttempt(updated);
  }

  async submitAttempt(user: AuthenticatedUser, attemptId: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, studentId: user.id },
    });
    if (!attempt) throw new NotFoundException('考试记录不存在');
    if (attempt.status !== 'IN_PROGRESS') return this.serializeAttempt(attempt);
    const exam = await this.prisma.exam.findUnique({ where: { id: attempt.examId } });
    if (!exam) throw new NotFoundException('考试不存在');
    const questions = parseJson<
      Array<{
        answer: unknown;
        content: string;
        explanation: string;
        id: string;
        options: string[];
        title: string;
        type: string;
      }>
    >(exam.questionSnapshot, []);
    const answers = parseJson<Record<string, unknown>>(attempt.answers, {});
    let objective = 0;
    let objectiveCount = 0;
    for (const question of questions) {
      if (question.type === 'PROGRAMMING') {
        await this.prisma.submission.create({
          data: {
            attemptId,
            content: JSON.stringify({ answer: answers[question.id] ?? null }),
            manualComment: '',
            maxScore: Number((question as { points?: number }).points ?? 10),
            questionId: question.id,
            questionSnapshot: JSON.stringify(question),
            questionTitle: question.title,
            status: 'PENDING',
            studentId: user.id,
            tenantId: membership.organizationId,
          },
        });
        continue;
      }
      objectiveCount += 1;
      if (sameAnswer(question.answer, answers[question.id])) objective += 1;
    }
    const score = objectiveCount
      ? Math.round((objective / objectiveCount) * 100)
      : null;
    const updated = await this.prisma.examAttempt.update({
      data: {
        answers: JSON.stringify(answers),
        score,
        status: 'SUBMITTED',
        submittedAt: new Date(),
      },
      where: { id: attemptId },
    });
    return {
      ...this.serializeAttempt(updated),
      releaseAnswers: exam.mode === 'MOCK' || exam.allowAnswerRelease,
    };
  }

  async attemptResult(user: AuthenticatedUser, attemptId: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, studentId: user.id, tenantId: membership.organizationId },
    });
    if (!attempt) throw new NotFoundException('考试记录不存在');
    const exam = await this.prisma.exam.findUnique({ where: { id: attempt.examId } });
    if (!exam) throw new NotFoundException('考试不存在');
    const reveal = exam.mode === 'MOCK' || exam.allowAnswerRelease;
    return {
      ...this.serializeAttempt(attempt),
      examTitle: exam.title,
      questions: reveal ? parseJson(exam.questionSnapshot, []) : undefined,
      releaseAnswers: reveal,
    };
  }

  async adminStats(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const [organizations, users, courses, questions, projects, exams, attempts] =
      await Promise.all([
        this.prisma.organization.count(),
        this.prisma.user.count(),
        this.prisma.course.count({ where: { status: { not: 'DELETED' } } }),
        this.prisma.question.count({ where: { status: { not: 'ARCHIVED' } } }),
        this.prisma.project.count({ where: { status: 'ACTIVE' } }),
        this.prisma.exam.count({ where: { status: 'PUBLISHED' } }),
        this.prisma.examAttempt.count(),
      ]);
    return {
      activeExams: exams,
      courses,
      organizations,
      projects,
      questions,
      students: await this.prisma.membership.count({ where: { role: 'STUDENT' } }),
      teachers: await this.prisma.membership.count({
        where: { role: { in: ['TEACHER', 'ORG_ADMIN', 'ORG_OWNER'] } },
      }),
      users,
      attempts,
    };
  }

  async adminOrganizations(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const organizations = await this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(
      organizations.map(async (item) => ({
        ...item,
        members: await this.prisma.membership.count({
          where: { tenantId: item.id, status: 'ACTIVE' },
        }),
      })),
    );
  }

  async adminUsers(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const memberships = await this.prisma.membership.findMany({
      where: { userId: { in: users.map((item) => item.id) } },
    });
    const organizations = await this.prisma.organization.findMany();
    const orgMap = new Map(organizations.map((item) => [item.id, item.name]));
    return users.map((item) => ({
      createdAt: item.createdAt,
      id: item.id,
      memberships: memberships
        .filter((membership) => membership.userId === item.id)
        .map((membership) => ({
          organizationName: orgMap.get(membership.tenantId),
          role: membership.role,
        })),
      name: item.name,
      phone: maskPhone(item.phone),
      platformRole: item.platformRole,
      status: item.status,
    }));
  }

  async adminCourses(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const courses = await this.prisma.course.findMany({
      orderBy: { createdAt: 'desc' },
      where: { status: { not: 'DELETED' } },
    });
    const orgs = await this.prisma.organization.findMany();
    const orgMap = new Map(orgs.map((item) => [item.id, item.name]));
    return courses.map((item) => ({
      ...item,
      organizationName: orgMap.get(item.tenantId),
      published: item.status === 'PUBLISHED',
    }));
  }

  async adminExams(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const rows = await this.prisma.exam.findMany({
      orderBy: { createdAt: 'desc' },
      where: { status: { not: 'DELETED' } },
    });
    const orgs = await this.prisma.organization.findMany();
    const orgMap = new Map(orgs.map((item) => [item.id, item.name]));
    return rows.map((item) => ({
      ...item,
      organizationName: orgMap.get(item.tenantId),
      published: item.status === 'PUBLISHED',
    }));
  }

  async updateOrganizationStatus(
    user: AuthenticatedUser,
    organizationId: string,
    status: string,
  ) {
    this.requireAdmin(user);
    if (!['ACTIVE', 'DISABLED'].includes(status)) {
      throw new BadRequestException('无效的机构状态');
    }
    await this.prisma.organization.update({
      data: { status },
      where: { id: organizationId },
    });
    await this.audit(user, null, 'organization.status', 'Organization', organizationId, { status });
    return { status };
  }

  async updateUserStatus(user: AuthenticatedUser, userId: string, status: string) {
    this.requireAdmin(user);
    if (!['ACTIVE', 'DISABLED'].includes(status)) {
      throw new BadRequestException('无效的账号状态');
    }
    await this.prisma.user.update({ data: { status }, where: { id: userId } });
    await this.audit(user, null, 'user.status', 'User', userId, { status });
    return { status };
  }

  async updateCourseStatus(
    user: AuthenticatedUser,
    courseId: string,
    status: string,
  ) {
    this.requireAdmin(user);
    if (!['DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'].includes(status)) {
      throw new BadRequestException('无效的课程状态');
    }
    const course = await this.prisma.course.update({
      data: {
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        status,
      },
      where: { id: courseId },
    });
    await this.audit(user, course.tenantId, 'course.status', 'Course', courseId, { status });
    return { status };
  }

  async auditLogs(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const rows = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const actors = await this.prisma.user.findMany({
      where: { id: { in: rows.map((item) => item.actorId).filter(Boolean) as string[] } },
    });
    const actorMap = new Map(actors.map((item) => [item.id, item.name]));
    return rows.map((row) => ({
      ...row,
      actorName: row.actorId ? actorMap.get(row.actorId) : '系统',
      detail: parseJson(row.detail, {}),
    }));
  }

  async systemHealth(user: AuthenticatedUser) {
    this.requireAdmin(user);
    let database = false;
    let redis = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch {}
    if (process.env.REDIS_URL) {
      const client = new Redis(process.env.REDIS_URL, {
        connectTimeout: 800,
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
      });
      try {
        await client.connect();
        redis = (await client.ping()) === 'PONG';
      } catch {
        redis = false;
      } finally {
        client.disconnect();
      }
    }
    const uploadDir = process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads';
    return {
      database,
      judge0: Boolean(process.env.JUDGE0_URL),
      redis,
      storage: {
        configured: uploadDir,
        exists: existsSync(uploadDir),
      },
      timestamp: new Date().toISOString(),
    };
  }

  async createEditorSession(
    user: AuthenticatedUser,
    input: {
      action?: 'edit' | 'run';
      attemptId?: string;
      kind: string;
      practiceAttemptId?: string;
      practiceQuestionId?: string;
      projectId?: string;
    },
  ) {
    const memberships = user.memberships;
    if (memberships.length === 0) throw new ForbiddenException('用户未加入机构');
    const orgs = await this.prisma.organization.findMany({
      where: { id: { in: memberships.map((item) => item.organizationId) } },
    });
    const kindAllowed = orgs.some((org) => org.allowedEditors.split(',').includes(input.kind));
    if (!kindAllowed) throw new ForbiddenException('当前机构未开放该编程环境');

    if (input.attemptId) {
      const attempt = await this.prisma.examAttempt.findFirst({
        where: { id: input.attemptId, studentId: user.id, status: 'IN_PROGRESS' },
      });
      if (!attempt) throw new ForbiddenException('考试会话无效');
      if (attempt.expiresAt && attempt.expiresAt < new Date()) {
        throw new ForbiddenException('考试已经截止');
      }
    }
    if (input.practiceAttemptId) {
      const attempt = await this.prisma.practiceAttempt.findFirst({
        where: {
          id: input.practiceAttemptId,
          status: 'IN_PROGRESS',
          studentId: user.id,
        },
      });
      if (!attempt) throw new ForbiddenException('练习会话已结束或无效');
      if (!input.practiceQuestionId) {
        throw new BadRequestException('练习编程题标识不能为空');
      }
      const questions = parseJson<Array<{ editorKind?: string; id: string; type: string }>>(
        attempt.questionSnapshot,
        [],
      );
      const question = questions.find(
        (item) => item.id === input.practiceQuestionId,
      );
      if (
        !question ||
        question.type !== 'PROGRAMMING' ||
        question.editorKind !== input.kind
      ) {
        throw new ForbiddenException('练习编程题与编辑器类型不匹配');
      }
    }

    if (!['scratch', 'python', 'cpp'].includes(input.kind)) {
      throw new BadRequestException('不支持的编辑器类型');
    }
    let canEdit = true;
    if (input.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: input.projectId, status: 'ACTIVE' },
      });
      if (!project) throw new NotFoundException('作品不存在');
      canEdit = project.ownerId === user.id;
      if (!canEdit) {
        const teacherTenants = user.memberships
          .filter((item) =>
            ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role),
          )
          .map((item) => item.organizationId);
        const submitted = await this.prisma.submission.findFirst({
          where: {
            projectId: input.projectId,
            tenantId: { in: teacherTenants },
          },
        });
        if (!submitted) throw new ForbiddenException('没有打开该作品的权限');
      }
    }
    if (input.action === 'run') canEdit = false;
    const ticket = randomUUID();
    const expiresAt = new Date(Date.now() + 60_000);
    const session = await this.prisma.editorSession.create({
      data: {
        attemptId: input.attemptId,
        canEdit,
        expiresAt,
        kind: input.kind,
        mode: input.attemptId
          ? 'EXAM'
          : input.projectId
            ? 'PERSONAL'
            : 'PRACTICE',
        practiceAttemptId: input.practiceAttemptId,
        practiceQuestionId: input.practiceQuestionId,
        projectAction: input.action ?? 'edit',
        projectId: input.projectId,
        tenantId: memberships[0]?.organizationId,
        ticketHash: createHash('sha256').update(ticket).digest('hex'),
        userId: user.id,
      },
    });
    const baseMap: Record<string, string | undefined> = {
      cpp: process.env.CPP_EDITOR_URL,
      python: process.env.PYTHON_EDITOR_URL,
      scratch: process.env.SCRATCH_EDITOR_URL,
    };
    const base =
      baseMap[input.kind] ??
      (input.kind === 'scratch'
        ? 'http://localhost:5181'
        : input.kind === 'python'
          ? 'http://localhost:5182'
          : 'http://localhost:5183');
    const normalizedBase = base.replace(/\/+$/, '');
    return {
      canEdit,
      editorMode: input.attemptId ? 'EXAM' : 'PRACTICE',
      expiresAt: expiresAt.toISOString(),
      id: session.id,
      kind: input.kind,
      launchUrl: `${normalizedBase}/?ticket=${encodeURIComponent(ticket)}&session=${session.id}&locale=zh-cn`,
      projectAction: input.action ?? 'edit',
      projectId: input.projectId,
      practiceAttemptId: input.practiceAttemptId,
      practiceQuestionId: input.practiceQuestionId,
      ticket,
    };
  }

  async exchangeEditorSession(ticket: string) {
    const ticketHash = createHash('sha256').update(ticket).digest('hex');
    const session = await this.prisma.editorSession.findUnique({
      where: { ticketHash },
    });
    if (
      !session ||
      session.consumedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
      throw new ForbiddenException('编辑器启动票据无效或已过期');
    }
    await this.prisma.editorSession.update({
      data: { consumedAt: new Date() },
      where: { id: session.id },
    });
    return {
      accessToken: await this.jwt.signAsync(
        { sub: session.userId },
        { expiresIn: session.attemptId ? '2h' : '12h' },
      ),
      attemptId: session.attemptId,
      canEdit: session.canEdit,
      expiresAt: session.expiresAt,
      kind: session.kind,
      mode: session.mode,
      projectAction: session.projectAction,
      projectId: session.projectId,
      practiceAttemptId: session.practiceAttemptId,
      practiceQuestionId: session.practiceQuestionId,
      user: await this.authSessionFor(session.userId),
    };
  }

  async listProjects(
    user: AuthenticatedUser,
    query: { kind?: string; scope?: string } = {},
  ) {
    if (query.scope === 'submitted') {
      const teacherTenants = user.memberships
        .filter((item) =>
          ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role),
        )
        .map((item) => item.organizationId);
      if (teacherTenants.length === 0) {
        throw new ForbiddenException('仅教师可查看学生提交');
      }
      const submissions = await this.prisma.submission.findMany({
        orderBy: { createdAt: 'desc' },
        where: {
          projectId: { not: null },
          tenantId: { in: teacherTenants },
        },
      });
      const projects = await this.prisma.project.findMany({
        where: {
          id: {
            in: submissions
              .map((item) => item.projectId)
              .filter(Boolean) as string[],
          },
          status: 'ACTIVE',
        },
      });
      const students = await this.prisma.user.findMany({
        where: { id: { in: submissions.map((item) => item.studentId) } },
      });
      const studentMap = new Map(students.map((item) => [item.id, item.name]));
      return projects
        .filter((item) => !query.kind || item.kind === query.kind)
        .map((project) => {
          const submission = submissions.find(
            (item) => item.projectId === project.id,
          );
          return {
            ...project,
            canDelete: false,
            canEdit: false,
            content: parseJson(project.content, {}),
            ownerName: submission
              ? studentMap.get(submission.studentId)
              : '学生',
            submissionId: submission?.id,
          };
        });
    }
    const rows = await this.prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      where: {
        ...(!query.kind ? {} : { kind: query.kind }),
        ownerId: user.id,
        status: 'ACTIVE',
      },
    });
    return rows.map((row) => ({
      ...row,
      canDelete: true,
      canEdit: true,
      content: parseJson(row.content, {}),
    }));
  }

  async getProject(user: AuthenticatedUser, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, status: 'ACTIVE' },
    });
    if (!project) throw new NotFoundException('作品不存在');
    let canEdit = project.ownerId === user.id;
    if (!canEdit) {
      const teacherTenants = user.memberships
        .filter((item) =>
          ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role),
        )
        .map((item) => item.organizationId);
      const submitted = await this.prisma.submission.findFirst({
        where: {
          projectId,
          tenantId: { in: teacherTenants },
        },
      });
      if (!submitted) throw new ForbiddenException('没有查看该作品的权限');
    }
    return {
      ...project,
      canDelete: canEdit,
      canEdit,
      content: parseJson(project.content, {}),
    };
  }

  async createProject(
    user: AuthenticatedUser,
    input: {
      attemptId?: string;
      content: Record<string, unknown>;
      kind: string;
      name: string;
      practiceAttemptId?: string;
      practiceQuestionId?: string;
    },
  ) {
    if (!['scratch', 'python', 'cpp'].includes(input.kind)) {
      throw new BadRequestException('不支持的编程语言');
    }
    const membership = user.memberships[0];
    if (!membership) throw new ForbiddenException('用户未加入机构');
    if (input.attemptId) {
      const attempt = await this.prisma.examAttempt.findFirst({
        where: { id: input.attemptId, studentId: user.id, status: 'IN_PROGRESS' },
      });
      if (!attempt) throw new ForbiddenException('考试会话无效');
    }
    if (input.practiceAttemptId) {
      const attempt = await this.prisma.practiceAttempt.findFirst({
        where: {
          id: input.practiceAttemptId,
          status: 'IN_PROGRESS',
          studentId: user.id,
        },
      });
      if (!attempt) throw new ForbiddenException('练习会话已结束或无效');
      if (!input.practiceQuestionId) {
        throw new BadRequestException('练习编程题标识不能为空');
      }
      const questions = parseJson<
        Array<{ editorKind?: string; id: string; type: string }>
      >(
        attempt.questionSnapshot,
        [],
      );
      const practiceQuestion = questions.find(
        (item) => item.id === input.practiceQuestionId,
      );
      if (!practiceQuestion) {
        throw new ForbiddenException('题目不在本次练习中');
      }
      if (
        practiceQuestion.type !== 'PROGRAMMING' ||
        practiceQuestion.editorKind !== input.kind
      ) {
        throw new ForbiddenException('练习编程题与作品类型不匹配');
      }
    }
    const row = await this.prisma.project.create({
      data: {
        attemptId: input.attemptId,
        content: JSON.stringify(input.content ?? {}),
        kind: input.kind,
        name: input.name || '未命名作品',
        ownerId: user.id,
        practiceAttemptId: input.practiceAttemptId,
        practiceQuestionId: input.practiceQuestionId,
        tenantId: membership.organizationId,
      },
    });
    return { ...row, content: parseJson(row.content, {}) };
  }

  async updateProject(
    user: AuthenticatedUser,
    projectId: string,
    input: {
      content: Record<string, unknown>;
      name: string;
      revision: number;
    },
  ) {
    const current = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: user.id, status: 'ACTIVE' },
    });
    if (!current) throw new NotFoundException('作品不存在');
    if (current.revision !== Number(input.revision)) {
      throw new ConflictException('作品已被其他窗口更新，请保留副本后重新打开');
    }
    const result = await this.prisma.project.updateMany({
      data: {
        content: JSON.stringify(input.content ?? {}),
        name: input.name || current.name,
        revision: current.revision + 1,
      },
      where: {
        id: projectId,
        ownerId: user.id,
        revision: current.revision,
        status: 'ACTIVE',
      },
    });
    if (result.count === 0) {
      throw new ConflictException('作品发生并发修改，请刷新后重试');
    }
    const row = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    return { ...row, content: parseJson(row.content, {}) };
  }

  async deleteProject(user: AuthenticatedUser, projectId: string) {
    const current = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: user.id, status: 'ACTIVE' },
    });
    if (!current) throw new NotFoundException('作品不存在');
    await this.prisma.project.update({
      data: { status: 'DELETED' },
      where: { id: projectId },
    });
    return { deleted: true };
  }

  async runCode(
    user: AuthenticatedUser,
    input: {
      code: string;
      compilerArgs?: string;
      executionArgs?: string;
      language: string;
      stdin?: string;
    },
  ) {
    if (user.memberships.length === 0) throw new ForbiddenException('用户未加入机构');
    if (process.env.CE_API_URL && input.language === 'cpp') {
      const response = await fetch(
        `${process.env.CE_API_URL.replace(/\/$/, '')}/api/compiler/${encodeURIComponent(
          process.env.CE_COMPILER_ID ?? 'g122',
        )}/compile`,
        {
          body: JSON.stringify({
            lang: 'c++',
            options: {
              compilerOptions: { executorRequest: true },
              executeParameters: {
                args: input.executionArgs?.split(/\s+/).filter(Boolean) ?? [],
                stdin: input.stdin ?? '',
              },
              filters: { execute: true },
              libraries: [],
              tools: [],
              userArguments: input.compilerArgs ?? '',
            },
            source: input.code,
          }),
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          method: 'POST',
        },
      );
      if (!response.ok) {
        throw new ServiceUnavailableException(`Compiler Explorer 返回 ${response.status}`);
      }
      const result = (await response.json()) as {
        buildResult?: { stderr?: string };
        execResult?: { code?: number; stderr?: string; stdout?: string };
      };
      return {
        compile: result.buildResult?.stderr,
        status: result.execResult ? `Program returned: ${result.execResult.code ?? 0}` : 'Compile failed',
        stderr: result.execResult?.stderr,
        stdout: result.execResult?.stdout,
      };
    }
    if (!process.env.JUDGE0_URL) {
      throw new ServiceUnavailableException(
        '判题服务不可用，请启动 Judge0 并配置 JUDGE0_URL。',
      );
    }
    const languageId = input.language === 'python' ? 71 : 54;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (process.env.JUDGE0_TOKEN) {
      headers['X-Auth-Token'] = process.env.JUDGE0_TOKEN;
    }
    const response = await fetch(
      `${process.env.JUDGE0_URL.replace(/\/$/, '')}/submissions?base64_encoded=false&wait=true`,
      {
        body: JSON.stringify({
          language_id: languageId,
          source_code: input.code,
          stdin: input.stdin ?? '',
        }),
        headers,
        method: 'POST',
      },
    );
    if (!response.ok) {
      throw new ServiceUnavailableException(`判题服务返回 ${response.status}`);
    }
    const result = (await response.json()) as {
      compile_output?: string;
      status?: { description?: string };
      stderr?: string;
      stdout?: string;
    };
    return {
      compile: result.compile_output,
      status: result.status?.description ?? 'UNKNOWN',
      stderr: result.stderr,
      stdout: result.stdout,
    };
  }

  async saveUpload(
    user: AuthenticatedUser,
    input: { contentBase64: string; fileName: string; mimeType?: string },
  ) {
    if (user.memberships.length === 0) throw new ForbiddenException('用户未加入机构');
    const buffer = Buffer.from(input.contentBase64, 'base64');
    if (buffer.length > Number(process.env.MAX_UPLOAD_MB ?? 100) * 1024 * 1024) {
      throw new BadRequestException('文件超过大小限制');
    }
    const hash = createHash('sha256').update(buffer).digest('hex');
    const safeName = path.basename(input.fileName).replace(/[^\w.-]+/g, '_');
    const dir = path.resolve(process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads');
    await mkdir(dir, { recursive: true });
    const storageKey = `${hash.slice(0, 2)}/${hash}-${safeName}`;
    const target = path.join(dir, storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
    const membership = user.memberships[0];
    const asset = await this.prisma.storedFile.create({
      data: {
        mimeType: input.mimeType ?? 'application/octet-stream',
        originalName: path.basename(input.fileName),
        ownerId: user.id,
        size: buffer.length,
        storageKey,
        tenantId: membership.organizationId,
      },
    });
    return {
      id: asset.id,
      hash,
      mimeType: input.mimeType ?? 'application/octet-stream',
      size: buffer.length,
      storageKey,
      url: `/api/v1/files/${asset.id}`,
    };
  }

  async readStoredFile(user: AuthenticatedUser, fileId: string) {
    const asset = await this.prisma.storedFile.findFirst({
      where: { id: fileId, status: 'ACTIVE' },
    });
    if (!asset) throw new NotFoundException('文件不存在');
    const membership = user.memberships.find(
      (item) => item.organizationId === asset.tenantId,
    );
    if (!membership && asset.ownerId !== user.id) {
      throw new ForbiddenException('没有读取该文件的权限');
    }
    const uploadDir = path.resolve(
      process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads',
    );
    const target = path.resolve(uploadDir, asset.storageKey);
    if (!target.startsWith(`${uploadDir}${path.sep}`)) {
      throw new BadRequestException('文件路径无效');
    }
    return {
      buffer: await readFile(target),
      mimeType: asset.mimeType,
      name: asset.originalName,
    };
  }

  private serializeAttempt(attempt: {
    answers: string;
    examId: string;
    expiresAt: Date | null;
    id: string;
    score: number | null;
    startedAt: Date;
    status: string;
    submittedAt: Date | null;
  }) {
    return {
      answers: parseJson(attempt.answers, {}),
      examId: attempt.examId,
      expiresAt: attempt.expiresAt,
      id: attempt.id,
      score: attempt.score,
      startedAt: attempt.startedAt,
      status: attempt.status,
      submittedAt: attempt.submittedAt,
    };
  }

  private safeExamQuestions(exam: { questionSnapshot: string }) {
    return parseJson<
      Array<{
        answer: unknown;
        content: string;
        explanation: string;
        id: string;
        options: string[];
        title: string;
        type: string;
      }>
    >(exam.questionSnapshot, []).map(
      ({ answer: _answer, explanation: _explanation, ...question }) => question,
    );
  }

  private async authSessionFor(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const memberships = await this.prisma.membership.findMany({
      where: { status: 'ACTIVE', userId },
    });
    return {
      id: user.id,
      memberships,
      name: user.name,
      phone: user.phone,
      platformRole: user.platformRole,
    };
  }
}
