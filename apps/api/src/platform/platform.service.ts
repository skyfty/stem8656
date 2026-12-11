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
    const [courses, questions, exams, classes, students] = await Promise.all([
      this.prisma.course.count({ where: { tenantId, status: { not: 'DELETED' } } }),
      this.prisma.question.count({ where: { tenantId, status: { not: 'DELETED' } } }),
      this.prisma.exam.count({ where: { tenantId, status: { not: 'DELETED' } } }),
      this.prisma.classGroup.count({ where: { tenantId, status: 'ACTIVE' } }),
      this.prisma.membership.count({ where: { tenantId, role: 'STUDENT', status: 'ACTIVE' } }),
    ]);
    return {
      classes,
      courses,
      exams,
      organizationName: membership.organizationName,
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

  async createCourse(
    user: AuthenticatedUser,
    input: {
      content?: string;
      description?: string;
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
        description: input.description ?? '',
        subject: input.subject || 'Scratch',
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

  async listTeacherQuestions(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    const rows = await this.prisma.question.findMany({
      orderBy: { updatedAt: 'desc' },
      where: {
        status: { not: 'DELETED' },
        tenantId: membership.organizationId,
      },
    });
    return rows.map((row) => ({
      ...row,
      answer: parseJson(row.answer, null),
      options: parseJson<string[]>(row.options, []),
    }));
  }

  async createQuestion(
    user: AuthenticatedUser,
    input: {
      answer: unknown;
      content: string;
      difficulty?: string;
      explanation?: string;
      options?: string[];
      subject: string;
      title: string;
      type: string;
    },
  ) {
    const membership = this.requireMembership(user, [
      'ORG_ADMIN',
      'ORG_OWNER',
      'TEACHER',
    ]);
    if (!input.title?.trim()) throw new BadRequestException('题目标题不能为空');
    const question = await this.prisma.question.create({
      data: {
        answer: JSON.stringify(input.answer ?? null),
        authorId: user.id,
        content: input.content ?? input.title,
        difficulty: input.difficulty ?? 'EASY',
        explanation: input.explanation ?? '',
        options: JSON.stringify(input.options ?? []),
        subject: input.subject || 'Python',
        tenantId: membership.organizationId,
        title: input.title,
        type: input.type || 'SINGLE',
      },
    });
    await this.audit(user, membership.organizationId, 'question.create', 'Question', question.id);
    return question;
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
    return rows.map((row) => ({
      autoScore: row.autoScore,
      content: parseJson(row.content, {}),
      createdAt: row.createdAt,
      id: row.id,
      manualComment: row.manualComment,
      manualScore: row.manualScore,
      status: row.status,
      studentName: userMap.get(row.studentId),
    }));
  }

  async gradeSubmission(
    user: AuthenticatedUser,
    submissionId: string,
    input: { comment?: string; score: number },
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
    await this.prisma.submission.update({
      data: {
        manualComment: input.comment ?? '',
        manualScore: Math.max(0, Number(input.score) || 0),
        status: 'GRADED',
      },
      where: { id: submissionId },
    });
    await this.audit(user, membership.organizationId, 'submission.grade', 'Submission', submissionId);
    return { graded: true };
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

  async joinClass(user: AuthenticatedUser, inviteCode: string) {
    const normalized = inviteCode.trim().toUpperCase();
    const classGroup = await this.prisma.classGroup.findFirst({
      where: { inviteCode: normalized, status: 'ACTIVE' },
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
    return {
      classId: classGroup.id,
      className: classGroup.name,
      organizationName: organization.name,
    };
  }

  async studentCourses(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const courses = await this.prisma.course.findMany({
      orderBy: { publishedAt: 'desc' },
      where: {
        status: 'PUBLISHED',
        tenantId: membership.organizationId,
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
          id: course.id,
          lessonCount: await this.prisma.courseLesson.count({
            where: { moduleId: { in: modules.map((item) => item.id) } },
          }),
          progress: progress.length
            ? Math.round(
                progress.reduce((total, item) => total + item.percent, 0) /
                  progress.length,
              )
            : 0,
          subject: course.subject,
          title: course.title,
        };
      }),
    );
  }

  async studentCourse(user: AuthenticatedUser, courseId: string) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: 'PUBLISHED',
        tenantId: membership.organizationId,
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

  async studentQuestions(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const rows = await this.prisma.question.findMany({
      orderBy: { createdAt: 'desc' },
      where: {
        status: 'PUBLISHED',
        tenantId: membership.organizationId,
      },
    });
    return rows.map((row) => ({
      content: row.content,
      difficulty: row.difficulty,
      id: row.id,
      options: parseJson<string[]>(row.options, []),
      subject: row.subject,
      title: row.title,
      type: row.type,
    }));
  }

  async checkQuestion(
    user: AuthenticatedUser,
    questionId: string,
    answer: unknown,
  ) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, tenantId: membership.organizationId },
    });
    if (!question) throw new NotFoundException('题目不存在');
    const expected = parseJson(question.answer, null);
    return {
      correct: sameAnswer(expected, answer),
      explanation: question.explanation,
    };
  }

  async studentExams(user: AuthenticatedUser) {
    const membership = this.requireMembership(user, ['STUDENT']);
    const exams = await this.prisma.exam.findMany({
      orderBy: [{ mode: 'asc' }, { publishedAt: 'desc' }],
      where: { status: 'PUBLISHED', tenantId: membership.organizationId },
    });
    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        examId: { in: exams.map((item) => item.id) },
        studentId: user.id,
      },
    });
    return exams.map((exam) => ({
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
            questionId: question.id,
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
        this.prisma.question.count({ where: { status: { not: 'DELETED' } } }),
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

  async adminQuestions(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const rows = await this.prisma.question.findMany({
      orderBy: { createdAt: 'desc' },
      where: { status: { not: 'DELETED' } },
    });
    const orgs = await this.prisma.organization.findMany();
    const orgMap = new Map(orgs.map((item) => [item.id, item.name]));
    return rows.map((item) => ({
      ...item,
      answer: parseJson(item.answer, null),
      options: parseJson(item.options, []),
      organizationName: orgMap.get(item.tenantId),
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
    input: { attemptId?: string; kind: string; projectId?: string },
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

    if (!['scratch', 'python', 'cpp'].includes(input.kind)) {
      throw new BadRequestException('不支持的编辑器类型');
    }
    const ticket = randomUUID();
    const expiresAt = new Date(Date.now() + 60_000);
    const session = await this.prisma.editorSession.create({
      data: {
        attemptId: input.attemptId,
        expiresAt,
        kind: input.kind,
        mode: input.attemptId ? 'EXAM' : input.projectId ? 'PERSONAL' : 'TEMPLATE',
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
      editorMode: input.attemptId ? 'EXAM' : 'PRACTICE',
      expiresAt: expiresAt.toISOString(),
      id: session.id,
      kind: input.kind,
      launchUrl: `${normalizedBase}/?ticket=${encodeURIComponent(ticket)}&session=${session.id}&locale=zh-cn`,
      projectId: input.projectId,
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
      expiresAt: session.expiresAt,
      kind: session.kind,
      mode: session.mode,
      projectId: session.projectId,
      user: await this.authSessionFor(session.userId),
    };
  }

  async listProjects(user: AuthenticatedUser) {
    const rows = await this.prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      where: { ownerId: user.id, status: 'ACTIVE' },
    });
    return rows.map((row) => ({
      ...row,
      content: parseJson(row.content, {}),
    }));
  }

  async createProject(
    user: AuthenticatedUser,
    input: {
      attemptId?: string;
      content: Record<string, unknown>;
      kind: string;
      name: string;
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
    const row = await this.prisma.project.create({
      data: {
        attemptId: input.attemptId,
        content: JSON.stringify(input.content ?? {}),
        kind: input.kind,
        name: input.name || '未命名作品',
        ownerId: user.id,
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
    return {
      hash,
      mimeType: input.mimeType ?? 'application/octet-stream',
      size: buffer.length,
      storageKey,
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
