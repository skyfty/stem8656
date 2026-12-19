import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, Question } from '@prisma/client';

import { PrismaService } from '../prisma.service';
import type { AuthenticatedUser } from '../platform/platform.types';

const QUESTION_TYPES = [
  'SINGLE',
  'MULTIPLE',
  'JUDGE',
  'FILL',
  'PROGRAMMING',
] as const;
const EDITOR_KINDS = ['scratch', 'python', 'cpp'] as const;
const CONTENT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;

type ContentStatus = (typeof CONTENT_STATUSES)[number];
type QuestionType = (typeof QUESTION_TYPES)[number];
type EditorKind = (typeof EDITOR_KINDS)[number];

type BankQuery = {
  categoryIds?: string;
  examCategory?: string;
  keyword?: string;
  knowledgePoint?: string;
  level?: string;
  levels?: string;
  mine?: string;
  page?: string;
  pageSize?: string;
  status?: string;
  subject?: string;
  tenantId?: string;
  type?: string;
  year?: string;
};

type ActorScope = {
  canManageAll: boolean;
  isAdmin: boolean;
  tenantId?: string;
  userId: string;
};

type PackageInput = {
  categoryIds?: string[];
  coverUrl?: null | string;
  description?: string;
  examCategory?: string;
  levels?: string[];
  status?: string;
  subject?: string;
  tenantId?: string;
  title?: string;
  year?: number | string;
};

type WorkbookInput = {
  description?: string;
  status?: string;
  title?: string;
};

type QuestionInput = {
  answer?: unknown;
  content?: string;
  difficulty?: string;
  editorKind?: string;
  estimatedMinutes?: number | string;
  explanation?: string;
  knowledgePoint?: string;
  options?: string[];
  points?: number | string;
  status?: string;
  tenantId?: string;
  title?: string;
  type?: string;
};

type PackageRecord = Prisma.QuestionPackageGetPayload<{
  include: {
    categories: { include: { category: true } };
    levels: true;
    workbooks: {
      include: {
        items: { include: { question: true } };
      };
    };
  };
}>;

type WorkbookRecord = Prisma.PracticeWorkbookGetPayload<{
  include: {
    items: { include: { question: true } };
    package: {
      include: {
        categories: { include: { category: true } };
        levels: true;
      };
    };
  };
}>;

type QuestionRecord = Prisma.QuestionGetPayload<{
  include: {
    workbookItems: {
      include: {
        workbook: {
          include: {
            package: true;
          };
        };
      };
    };
  };
}>;

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function splitValues(value?: string) {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function sameAnswer(expected: unknown, actual: unknown) {
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      expected.length === actual.length &&
      expected.every((value) => actual.includes(value))
    );
  }
  return (
    String(expected ?? '')
      .trim()
      .toLowerCase() ===
    String(actual ?? '')
      .trim()
      .toLowerCase()
  );
}

function clampPage(value?: string) {
  return Math.max(1, Number.parseInt(value ?? '1', 10) || 1);
}

function clampPageSize(value?: string) {
  return Math.min(60, Math.max(1, Number.parseInt(value ?? '20', 10) || 20));
}

@Injectable()
export class QuestionBankService {
  constructor(private readonly prisma: PrismaService) {}

  private teacherScope(
    user: AuthenticatedUser,
    requestedTenantId?: string,
  ): ActorScope {
    const memberships = user.memberships.filter((item) =>
      ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role),
    );
    const membership = requestedTenantId
      ? memberships.find((item) => item.organizationId === requestedTenantId)
      : memberships[0];
    if (!membership) {
      throw new ForbiddenException('当前账号没有题库管理权限');
    }
    return {
      canManageAll: ['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role),
      isAdmin: false,
      tenantId: membership.organizationId,
      userId: user.id,
    };
  }

  private adminScope(user: AuthenticatedUser): ActorScope {
    if (user.platformRole !== 'ADMIN') {
      throw new ForbiddenException('仅平台管理员可执行该操作');
    }
    return {
      canManageAll: true,
      isAdmin: true,
      userId: user.id,
    };
  }

  private studentScope(user: AuthenticatedUser): ActorScope {
    const membership = user.memberships.find((item) => item.role === 'STUDENT');
    if (!membership) throw new ForbiddenException('仅学生可参加练习');
    return {
      canManageAll: false,
      isAdmin: false,
      tenantId: membership.organizationId,
      userId: user.id,
    };
  }

  private canEdit(scope: ActorScope, record: { authorId: string }) {
    return (
      scope.isAdmin || scope.canManageAll || record.authorId === scope.userId
    );
  }

  private categoryPath(
    categoryId: string,
    categories: Array<{ id: string; name: string; parentId: null | string }>,
  ) {
    const names: string[] = [];
    const visited = new Set<string>();
    let current = categories.find((item) => item.id === categoryId);
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      names.unshift(current.name);
      current = current.parentId
        ? categories.find((item) => item.id === current?.parentId)
        : undefined;
    }
    return names.join(' / ');
  }

  private async categoryDescendants(categoryIds: string[]) {
    if (!categoryIds.length) return [];
    const categories = await this.prisma.questionCategory.findMany();
    const selected = new Set(categoryIds);
    let changed = true;
    while (changed) {
      changed = false;
      for (const category of categories) {
        if (
          category.parentId &&
          selected.has(category.parentId) &&
          !selected.has(category.id)
        ) {
          selected.add(category.id);
          changed = true;
        }
      }
    }
    return [...selected];
  }

  private buildCategoryTree(
    categories: Array<{
      createdAt: Date;
      id: string;
      name: string;
      parentId: null | string;
      sortOrder: number;
      status: string;
      updatedAt: Date;
    }>,
  ) {
    const nodes = new Map(
      categories.map((category) => [
        category.id,
        {
          ...category,
          children: [] as unknown[],
          path: this.categoryPath(category.id, categories),
        },
      ]),
    );
    const roots: unknown[] = [];
    for (const node of nodes.values()) {
      if (node.parentId && nodes.has(node.parentId)) {
        nodes.get(node.parentId)?.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async categories(user: AuthenticatedUser, includeArchived = false) {
    const isAdmin = user.platformRole === 'ADMIN';
    const rows = await this.prisma.questionCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      where: includeArchived && isAdmin ? {} : { status: { not: 'ARCHIVED' } },
    });
    return this.buildCategoryTree(rows);
  }

  async createCategory(
    user: AuthenticatedUser,
    input: {
      name?: string;
      parentId?: null | string;
      sortOrder?: number | string;
      status?: string;
    },
  ) {
    this.adminScope(user);
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('分类名称不能为空');
    if (input.parentId) {
      const parent = await this.prisma.questionCategory.findUnique({
        where: { id: input.parentId },
      });
      if (!parent) throw new NotFoundException('父分类不存在');
    }
    return this.prisma.questionCategory.create({
      data: {
        name,
        parentId: input.parentId || null,
        sortOrder: Number(input.sortOrder) || 0,
        status: this.normalizeStatus(input.status, 'PUBLISHED'),
      },
    });
  }

  async updateCategory(
    user: AuthenticatedUser,
    categoryId: string,
    input: {
      name?: string;
      parentId?: null | string;
      sortOrder?: number | string;
      status?: string;
    },
  ) {
    this.adminScope(user);
    const current = await this.prisma.questionCategory.findUnique({
      where: { id: categoryId },
    });
    if (!current) throw new NotFoundException('分类不存在');
    if (input.parentId) {
      if (input.parentId === categoryId) {
        throw new BadRequestException('分类不能以自身作为父分类');
      }
      const all = await this.prisma.questionCategory.findMany();
      let cursor = all.find((item) => item.id === input.parentId);
      while (cursor?.parentId) {
        if (cursor.parentId === categoryId) {
          throw new BadRequestException('分类层级不能形成循环');
        }
        cursor = all.find((item) => item.id === cursor?.parentId);
      }
    }
    return this.prisma.questionCategory.update({
      data: {
        ...(typeof input.name === 'string'
          ? { name: input.name.trim() || current.name }
          : {}),
        ...(input.parentId !== undefined
          ? { parentId: input.parentId || null }
          : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: Number(input.sortOrder) || 0 }
          : {}),
        ...(input.status !== undefined
          ? { status: this.normalizeStatus(input.status, current.status) }
          : {}),
      },
      where: { id: categoryId },
    });
  }

  async archiveCategory(user: AuthenticatedUser, categoryId: string) {
    this.adminScope(user);
    const current = await this.prisma.questionCategory.findUnique({
      where: { id: categoryId },
    });
    if (!current) throw new NotFoundException('分类不存在');
    return this.prisma.questionCategory.update({
      data: { status: 'ARCHIVED' },
      where: { id: categoryId },
    });
  }

  private normalizeStatus(
    value: string | undefined,
    fallback: string,
  ): ContentStatus {
    if (value && CONTENT_STATUSES.includes(value as ContentStatus)) {
      return value as ContentStatus;
    }
    if (CONTENT_STATUSES.includes(fallback as ContentStatus)) {
      return fallback as ContentStatus;
    }
    return 'DRAFT';
  }

  private packageInclude = {
    categories: { include: { category: true } },
    levels: { orderBy: { sortOrder: 'asc' as const } },
    workbooks: {
      include: {
        items: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' as const },
        },
      },
      orderBy: { sortOrder: 'asc' as const },
    },
  } satisfies Prisma.QuestionPackageInclude;

  private categoryMapFor(row: PackageRecord) {
    return row.categories.map((link) => ({
      id: link.category.id,
      name: link.category.name,
      path: link.category.name,
    }));
  }

  private serializePackage(
    row: PackageRecord,
    scope: ActorScope,
    studentMode = false,
  ) {
    const visibleWorkbooks = studentMode
      ? row.workbooks.filter((item) => item.status === 'PUBLISHED')
      : row.workbooks;
    return {
      ...row,
      canDelete: this.canEdit(scope, row),
      canEdit: this.canEdit(scope, row),
      categories: this.categoryMapFor(row),
      levels: row.levels.map((item) => item.level),
      questionCount: visibleWorkbooks.reduce(
        (sum, workbook) =>
          sum +
          workbook.items.filter(
            (item) => !studentMode || item.question.status === 'PUBLISHED',
          ).length,
        0,
      ),
      workbookCount: visibleWorkbooks.length,
      workbooks: visibleWorkbooks.map((workbook) => ({
        description: workbook.description,
        id: workbook.id,
        packageId: workbook.packageId,
        questionCount: workbook.items.filter(
          (item) => !studentMode || item.question.status === 'PUBLISHED',
        ).length,
        sortOrder: workbook.sortOrder,
        status: workbook.status,
        title: workbook.title,
        updatedAt: workbook.updatedAt,
      })),
    };
  }

  private packageWhere(
    scope: ActorScope,
    query: BankQuery,
    studentMode = false,
  ): Prisma.QuestionPackageWhereInput {
    const status = studentMode
      ? 'PUBLISHED'
      : query.status && query.status !== 'ALL'
        ? query.status
        : { not: 'ARCHIVED' };
    const levels = splitValues(query.levels || query.level);
    const categoryIds = splitValues(query.categoryIds);
    return {
      ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      ...(query.mine === '1' ? { authorId: scope.userId } : {}),
      ...(query.subject && query.subject !== 'ALL'
        ? { subject: query.subject }
        : {}),
      ...(query.examCategory && query.examCategory !== 'ALL'
        ? { examCategory: query.examCategory }
        : {}),
      ...(query.year && query.year !== 'ALL'
        ? { year: Number(query.year) }
        : {}),
      ...(levels.length ? { levels: { some: { level: { in: levels } } } } : {}),
      ...(categoryIds.length
        ? {
            categories: {
              some: { categoryId: { in: categoryIds } },
            },
          }
        : {}),
      ...(query.keyword?.trim()
        ? {
            OR: [
              { title: { contains: query.keyword.trim() } },
              { description: { contains: query.keyword.trim() } },
            ],
          }
        : {}),
      status,
    };
  }

  async listPackages(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'STUDENT' | 'TEACHER',
    query: BankQuery = {},
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : portal === 'STUDENT'
          ? this.studentScope(user)
          : this.teacherScope(user, query.tenantId);
    let allowedIds: string[] | undefined;
    if (portal === 'STUDENT') {
      const classIds = await this.studentClassIds(scope);
      const grants = await this.prisma.questionPackageGrant.findMany({
        where: {
          OR: [
            { targetId: scope.userId, targetType: 'STUDENT' },
            ...(classIds.length
              ? [{ targetId: { in: classIds }, targetType: 'CLASS' }]
              : []),
          ],
          status: 'ACTIVE',
          tenantId: scope.tenantId,
        },
      });
      allowedIds = grants
        .filter((item) => !item.expiresAt || item.expiresAt > new Date())
        .map((item) => item.packageId);
      if (!allowedIds.length) {
        return { items: [], page: 1, pageSize: 20, total: 0 };
      }
    }
    const categoryIds = await this.categoryDescendants(
      splitValues(query.categoryIds),
    );
    const where = {
      ...this.packageWhere(scope, query, portal === 'STUDENT'),
      ...(query.tenantId && scope.isAdmin ? { tenantId: query.tenantId } : {}),
      ...(allowedIds ? { id: { in: allowedIds } } : {}),
      ...(categoryIds.length
        ? {
            categories: {
              some: { categoryId: { in: categoryIds } },
            },
          }
        : {}),
    } satisfies Prisma.QuestionPackageWhereInput;
    const page = clampPage(query.page);
    const pageSize = clampPageSize(query.pageSize);
    const [total, rows] = await Promise.all([
      this.prisma.questionPackage.count({ where }),
      this.prisma.questionPackage.findMany({
        include: this.packageInclude,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
      }),
    ]);
    return {
      items: rows.map((row) =>
        this.serializePackage(row, scope, portal === 'STUDENT'),
      ),
      page,
      pageSize,
      total,
    };
  }

  async packageDetail(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'STUDENT' | 'TEACHER',
    packageId: string,
    query: BankQuery = {},
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : portal === 'STUDENT'
          ? this.studentScope(user)
          : this.teacherScope(user, query.tenantId);
    if (portal === 'STUDENT') {
      await this.requireStudentPackage(scope, packageId);
    }
    const row = await this.prisma.questionPackage.findFirst({
      include: this.packageInclude,
      where: {
        id: packageId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(portal === 'STUDENT' ? { status: 'PUBLISHED' } : {}),
      },
    });
    if (!row) throw new NotFoundException('练习包不存在');
    const result = this.serializePackage(row, scope, portal === 'STUDENT');
    const workbookRows =
      portal === 'STUDENT'
        ? row.workbooks.filter((item) => item.status === 'PUBLISHED')
        : row.workbooks;
    const attempts =
      portal === 'STUDENT'
        ? await this.prisma.practiceAttempt.findMany({
            orderBy: { startedAt: 'desc' },
            where: { packageId, studentId: scope.userId },
          })
        : [];
    return {
      ...result,
      workbooks: workbookRows.map((workbook) => ({
        ...workbook,
        canEdit: this.canEdit(scope, workbook),
        items: undefined,
        questionCount: workbook.items.filter(
          (item) =>
            portal !== 'STUDENT' || item.question.status === 'PUBLISHED',
        ).length,
        attempts: attempts.filter(
          (attempt) => attempt.workbookId === workbook.id,
        ),
      })),
    };
  }

  async meta(user: AuthenticatedUser, portal: 'ADMIN' | 'STUDENT' | 'TEACHER') {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : portal === 'STUDENT'
          ? this.studentScope(user)
          : this.teacherScope(user);
    const packages = await this.prisma.questionPackage.findMany({
      include: { levels: true },
      where: {
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(portal === 'STUDENT'
          ? { status: 'PUBLISHED' }
          : { status: { not: 'ARCHIVED' } }),
      },
    });
    const categories = await this.categories(user);
    return {
      categories,
      examCategories: [
        ...new Set(packages.map((item) => item.examCategory).filter(Boolean)),
      ].sort(),
      levels: [
        ...new Set(
          packages.flatMap((item) => item.levels.map((level) => level.level)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      subjects: [
        ...new Set(packages.map((item) => item.subject).filter(Boolean)),
      ].sort(),
      years: [...new Set(packages.map((item) => item.year))].sort(
        (a, b) => b - a,
      ),
    };
  }

  async createPackage(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    input: PackageInput,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, input.tenantId);
    const tenantId = scope.isAdmin ? input.tenantId : scope.tenantId;
    if (!tenantId) throw new BadRequestException('请选择目标机构');
    const data = this.validatePackageInput(input);
    const levelValues = [
      ...new Set(data.levels.map((item) => item.trim())),
    ].filter(Boolean);
    if (!levelValues.length) throw new BadRequestException('至少选择一个级别');
    if (!data.categoryIds.length) {
      throw new BadRequestException('至少选择一个知识分类');
    }
    const categoryCount = await this.prisma.questionCategory.count({
      where: { id: { in: data.categoryIds }, status: { not: 'ARCHIVED' } },
    });
    if (categoryCount !== data.categoryIds.length) {
      throw new BadRequestException('包含无效或已归档的知识分类');
    }
    const created = await this.prisma.questionPackage.create({
      data: {
        authorId: user.id,
        categories: {
          create: data.categoryIds.map((categoryId) => ({ categoryId })),
        },
        coverUrl: data.coverUrl,
        description: data.description,
        examCategory: data.examCategory,
        levels: {
          create: levelValues.map((level, sortOrder) => ({ level, sortOrder })),
        },
        status: 'DRAFT',
        subject: data.subject,
        tenantId,
        title: data.title,
        year: data.year,
      },
      include: this.packageInclude,
    });
    await this.audit(user, tenantId, 'question_package.create', created.id);
    return this.serializePackage(created, scope);
  }

  private validatePackageInput(input: PackageInput) {
    const title = input.title?.trim();
    const subject = input.subject?.trim();
    const examCategory = input.examCategory?.trim();
    const year = Number(input.year);
    if (!title) throw new BadRequestException('练习包名称不能为空');
    if (!subject) throw new BadRequestException('科目不能为空');
    if (!examCategory) throw new BadRequestException('考试/比赛不能为空');
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new BadRequestException('年份格式不正确');
    }
    return {
      categoryIds: [
        ...new Set((input.categoryIds ?? []).map((item) => item.trim())),
      ].filter(Boolean),
      coverUrl: input.coverUrl || null,
      description: input.description?.trim() ?? '',
      examCategory,
      levels: input.levels ?? [],
      subject,
      title,
      year,
    };
  }

  private async packageForManage(
    user: AuthenticatedUser,
    packageId: string,
    portal: 'ADMIN' | 'TEACHER',
    tenantId?: string,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, tenantId);
    const row = await this.prisma.questionPackage.findFirst({
      include: this.packageInclude,
      where: {
        id: packageId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
    });
    if (!row) throw new NotFoundException('练习包不存在');
    if (!this.canEdit(scope, row)) {
      throw new ForbiddenException('只能修改本人创建的练习包');
    }
    return { row, scope };
  }

  async updatePackage(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    packageId: string,
    input: PackageInput,
  ) {
    const { row, scope } = await this.packageForManage(
      user,
      packageId,
      portal,
      input.tenantId,
    );
    const nextStatus = input.status
      ? this.normalizeStatus(input.status, row.status)
      : (row.status as ContentStatus);
    const nextTitle = input.title?.trim() ?? row.title;
    const nextDescription = input.description ?? row.description;
    const nextCover =
      input.coverUrl !== undefined ? input.coverUrl : row.coverUrl;
    const nextSubject = input.subject?.trim() ?? row.subject;
    const nextExam = input.examCategory?.trim() ?? row.examCategory;
    const nextYear = input.year !== undefined ? Number(input.year) : row.year;
    if (!nextTitle) throw new BadRequestException('练习包名称不能为空');
    if (!nextSubject) throw new BadRequestException('科目不能为空');
    if (!nextExam) throw new BadRequestException('考试/比赛不能为空');
    if (!Number.isInteger(nextYear) || nextYear < 2000 || nextYear > 2100) {
      throw new BadRequestException('年份格式不正确');
    }
    const levelValues =
      input.levels === undefined
        ? row.levels.map((item) => item.level)
        : [...new Set(input.levels.map((item) => item.trim()).filter(Boolean))];
    const categoryIds =
      input.categoryIds === undefined
        ? row.categories.map((item) => item.categoryId)
        : [...new Set(input.categoryIds)];
    if (!levelValues.length) throw new BadRequestException('至少选择一个级别');
    if (!categoryIds.length) {
      throw new BadRequestException('至少选择一个知识分类');
    }
    if (nextStatus === 'PUBLISHED') {
      this.assertPackagePublishable(
        row.workbooks.map((workbook) => ({
          ...workbook,
          items: workbook.items,
        })),
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.questionPackage.update({
        data: {
          coverUrl: nextCover,
          description: nextDescription,
          examCategory: nextExam,
          status: nextStatus,
          subject: nextSubject,
          title: nextTitle,
          year: nextYear,
          ...(nextStatus === 'PUBLISHED' && row.status !== 'PUBLISHED'
            ? { publishedAt: new Date() }
            : {}),
        },
        where: { id: packageId },
      });
      if (input.levels !== undefined) {
        await tx.questionPackageLevel.deleteMany({ where: { packageId } });
        await tx.questionPackageLevel.createMany({
          data: levelValues.map((level, sortOrder) => ({
            level,
            packageId,
            sortOrder,
          })),
        });
      }
      if (input.categoryIds !== undefined) {
        await tx.questionPackageCategory.deleteMany({
          where: { packageId },
        });
        await tx.questionPackageCategory.createMany({
          data: categoryIds.map((categoryId) => ({ categoryId, packageId })),
        });
      }
    });
    await this.audit(user, row.tenantId, 'question_package.update', packageId, {
      status: nextStatus,
    });
    return this.packageDetail(
      user,
      portal,
      packageId,
      scope.isAdmin ? { tenantId: row.tenantId } : {},
    );
  }

  private assertPackagePublishable(
    workbooks: Array<{
      items: Array<{ question: { status: string } }>;
      status: string;
    }>,
  ) {
    const published = workbooks.filter(
      (workbook) =>
        workbook.status === 'PUBLISHED' &&
        workbook.items.some((item) => item.question.status === 'PUBLISHED'),
    );
    if (!published.length) {
      throw new ConflictException(
        '发布练习包前，至少需要一本包含已发布题目的已发布练习册',
      );
    }
  }

  async archivePackage(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    packageId: string,
    tenantId?: string,
  ) {
    const { row, scope } = await this.packageForManage(
      user,
      packageId,
      portal,
      tenantId,
    );
    await this.prisma.questionPackage.update({
      data: { status: 'ARCHIVED' },
      where: { id: packageId },
    });
    await this.audit(user, row.tenantId, 'question_package.archive', packageId);
    return { archived: true, scope };
  }

  private workbookInclude = {
    items: {
      include: { question: true },
      orderBy: { sortOrder: 'asc' as const },
    },
    package: {
      include: {
        categories: { include: { category: true } },
        levels: { orderBy: { sortOrder: 'asc' as const } },
      },
    },
  } satisfies Prisma.PracticeWorkbookInclude;

  private serializeWorkbook(row: WorkbookRecord, scope: ActorScope) {
    return {
      ...row,
      canEdit: this.canEdit(scope, row),
      categoryIds: row.package.categories.map((item) => item.categoryId),
      examCategory: row.package.examCategory,
      levels: row.package.levels.map((item) => item.level),
      packageTitle: row.package.title,
      questionCount: row.items.filter(
        (item) =>
          scope.isAdmin ||
          scope.canManageAll ||
          item.question.status === 'PUBLISHED',
      ).length,
      subject: row.package.subject,
      year: row.package.year,
    };
  }

  async createWorkbook(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    packageId: string,
    input: WorkbookInput & { tenantId?: string },
  ) {
    const { row: pkg, scope } = await this.packageForManage(
      user,
      packageId,
      portal,
      input.tenantId,
    );
    if (!this.canEdit(scope, pkg)) {
      throw new ForbiddenException('只能修改本人创建的练习包');
    }
    const title = input.title?.trim();
    if (!title) throw new BadRequestException('练习册名称不能为空');
    const count = await this.prisma.practiceWorkbook.count({
      where: { packageId },
    });
    const workbook = await this.prisma.practiceWorkbook.create({
      data: {
        authorId: user.id,
        description: input.description?.trim() ?? '',
        packageId,
        sortOrder: count,
        status: 'DRAFT',
        tenantId: pkg.tenantId,
        title,
      },
      include: this.workbookInclude,
    });
    await this.audit(
      user,
      pkg.tenantId,
      'practice_workbook.create',
      workbook.id,
    );
    return this.serializeWorkbook(workbook, scope);
  }

  private async workbookForManage(
    user: AuthenticatedUser,
    workbookId: string,
    portal: 'ADMIN' | 'TEACHER',
    tenantId?: string,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, tenantId);
    const row = await this.prisma.practiceWorkbook.findFirst({
      include: this.workbookInclude,
      where: {
        id: workbookId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
    });
    if (!row) throw new NotFoundException('练习册不存在');
    if (!this.canEdit(scope, row)) {
      throw new ForbiddenException('只能修改本人创建的练习册');
    }
    return { row, scope };
  }

  async workbookDetail(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'STUDENT' | 'TEACHER',
    workbookId: string,
    query: BankQuery = {},
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : portal === 'STUDENT'
          ? this.studentScope(user)
          : this.teacherScope(user, query.tenantId);
    const row = await this.prisma.practiceWorkbook.findFirst({
      include: this.workbookInclude,
      where: {
        id: workbookId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(portal === 'STUDENT' ? { status: 'PUBLISHED' } : {}),
      },
    });
    if (!row) throw new NotFoundException('练习册不存在');
    if (portal === 'STUDENT') {
      const access = await this.requireStudentPackage(scope, row.packageId);
      return {
        ...this.serializeWorkbook(row, scope),
        allowExplanation: access.allowExplanation,
        items: row.items
          .filter((item) => item.question.status === 'PUBLISHED')
          .map((item, index) => ({
            ...this.safeQuestion(item.question, false),
            sortOrder: item.sortOrder ?? index,
          })),
        activeAttempt: await this.prisma.practiceAttempt.findFirst({
          orderBy: { startedAt: 'desc' },
          where: {
            status: 'IN_PROGRESS',
            studentId: scope.userId,
            workbookId,
          },
        }),
        history: await this.prisma.practiceAttempt.findMany({
          orderBy: { startedAt: 'desc' },
          where: { studentId: scope.userId, workbookId },
        }),
      };
    }
    const questionIds = row.items.map((item) => item.questionId);
    const answers = questionIds.length
      ? await this.prisma.practiceAnswer.findMany({
          where: { questionId: { in: questionIds } },
        })
      : [];
    return {
      ...this.serializeWorkbook(row, scope),
      items: row.items.map((item) => {
        const relevant = answers.filter(
          (answer) =>
            answer.questionId === item.questionId && answer.correct !== null,
        );
        return {
          ...this.serializeSolutionQuestion(item.question),
          canEdit: this.canEdit(scope, item.question),
          passRate: relevant.length
            ? Math.round(
                (relevant.filter((answer) => answer.correct).length /
                  relevant.length) *
                  100,
              )
            : null,
          sortOrder: item.sortOrder,
        };
      }),
    };
  }

  async updateWorkbook(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    workbookId: string,
    input: WorkbookInput,
  ) {
    const { row, scope } = await this.workbookForManage(
      user,
      workbookId,
      portal,
      input.title ? undefined : undefined,
    );
    const nextStatus = input.status
      ? this.normalizeStatus(input.status, row.status)
      : (row.status as ContentStatus);
    const title = input.title?.trim() ?? row.title;
    if (!title) throw new BadRequestException('练习册名称不能为空');
    if (nextStatus === 'PUBLISHED') {
      const hasPublishedQuestion = row.items.some(
        (item) => item.question.status === 'PUBLISHED',
      );
      if (!hasPublishedQuestion) {
        throw new ConflictException('发布练习册前至少需要一道已发布题目');
      }
    }
    await this.prisma.practiceWorkbook.update({
      data: {
        description: input.description ?? row.description,
        status: nextStatus,
        title,
        ...(nextStatus === 'PUBLISHED' && row.status !== 'PUBLISHED'
          ? { publishedAt: new Date() }
          : {}),
      },
      where: { id: workbookId },
    });
    await this.audit(
      user,
      row.tenantId,
      'practice_workbook.update',
      workbookId,
      {
        status: nextStatus,
      },
    );
    return this.workbookDetail(user, portal, workbookId, {
      tenantId: scope.isAdmin ? row.tenantId : undefined,
    });
  }

  async archiveWorkbook(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    workbookId: string,
    tenantId?: string,
  ) {
    const { row } = await this.workbookForManage(
      user,
      workbookId,
      portal,
      tenantId,
    );
    await this.prisma.practiceWorkbook.update({
      data: { status: 'ARCHIVED' },
      where: { id: workbookId },
    });
    await this.audit(
      user,
      row.tenantId,
      'practice_workbook.archive',
      workbookId,
    );
    return { archived: true };
  }

  async reorderWorkbooks(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    packageId: string,
    workbookIds: string[],
    tenantId?: string,
  ) {
    const { row: pkg, scope } = await this.packageForManage(
      user,
      packageId,
      portal,
      tenantId,
    );
    const valid = await this.prisma.practiceWorkbook.findMany({
      where: { id: { in: workbookIds }, packageId },
    });
    const validIds = new Set(valid.map((item) => item.id));
    await this.prisma.$transaction(
      workbookIds
        .filter((id) => validIds.has(id))
        .map((id, sortOrder) =>
          this.prisma.practiceWorkbook.update({
            data: { sortOrder },
            where: { id },
          }),
        ),
    );
    await this.audit(
      user,
      pkg.tenantId,
      'practice_workbook.reorder',
      packageId,
    );
    return { count: validIds.size, scope };
  }

  async setWorkbookItems(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    workbookId: string,
    questionIds: string[],
    tenantId?: string,
  ) {
    const { row, scope } = await this.workbookForManage(
      user,
      workbookId,
      portal,
      tenantId,
    );
    const valid = await this.prisma.question.findMany({
      where: {
        id: { in: questionIds },
        status: { not: 'ARCHIVED' },
        tenantId: row.tenantId,
      },
    });
    const validIds = new Set(valid.map((item) => item.id));
    await this.prisma.$transaction(async (tx) => {
      await tx.practiceWorkbookItem.deleteMany({ where: { workbookId } });
      const ordered = [...new Set(questionIds)].filter((id) =>
        validIds.has(id),
      );
      if (ordered.length) {
        await tx.practiceWorkbookItem.createMany({
          data: ordered.map((questionId, sortOrder) => ({
            questionId,
            sortOrder,
            tenantId: row.tenantId,
            workbookId,
          })),
        });
      }
      await tx.practiceWorkbook.update({
        data: { updatedAt: new Date() },
        where: { id: workbookId },
      });
    });
    await this.audit(user, row.tenantId, 'practice_workbook.items', workbookId);
    return { count: validIds.size, scope };
  }

  async listQuestions(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    query: BankQuery = {},
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, query.tenantId);
    const where: Prisma.QuestionWhereInput = {
      ...(query.tenantId && scope.isAdmin
        ? { tenantId: query.tenantId }
        : scope.tenantId
          ? { tenantId: scope.tenantId }
          : {}),
      ...(query.mine === '1' ? { authorId: user.id } : {}),
      ...(query.type && query.type !== 'ALL' ? { type: query.type } : {}),
      ...(query.status && query.status !== 'ALL'
        ? { status: query.status }
        : { status: { not: 'ARCHIVED' } }),
      ...(query.knowledgePoint
        ? { knowledgePoint: { contains: query.knowledgePoint.trim() } }
        : {}),
      ...(query.subject && query.subject !== 'ALL'
        ? {
            workbookItems: {
              some: { workbook: { package: { subject: query.subject } } },
            },
          }
        : {}),
      ...(query.keyword?.trim()
        ? {
            OR: [
              { title: { contains: query.keyword.trim() } },
              { content: { contains: query.keyword.trim() } },
              { knowledgePoint: { contains: query.keyword.trim() } },
            ],
          }
        : {}),
    };
    const page = clampPage(query.page);
    const pageSize = clampPageSize(query.pageSize);
    const [total, rows] = await Promise.all([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        include: {
          workbookItems: {
            include: { workbook: { include: { package: true } } },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
      }),
    ]);
    return {
      items: rows.map((row) =>
        this.serializeQuestion(row, this.canEdit(scope, row)),
      ),
      page,
      pageSize,
      total,
    };
  }

  private serializeQuestion(row: QuestionRecord, canEdit = true) {
    return {
      ...this.serializeSolutionQuestion(row),
      canEdit,
      packageUsage: [
        ...new Map(
          row.workbookItems.map((item) => [
            item.workbook.package.id,
            {
              id: item.workbook.package.id,
              subject: item.workbook.package.subject,
              title: item.workbook.package.title,
            },
          ]),
        ).values(),
      ],
      workbookItems: undefined,
    };
  }

  private serializeSolutionQuestion(row: Question) {
    return this.safeQuestion(row, true);
  }

  private safeQuestion(
    row: {
      answer: string;
      content: string;
      createdAt?: Date;
      difficulty: string;
      editorKind: string;
      estimatedMinutes?: number;
      explanation: string;
      id: string;
      knowledgePoint: string;
      options: string;
      points: number;
      rubric?: string;
      status?: string;
      title: string;
      type: string;
      updatedAt?: Date;
    },
    includeSolution: boolean,
  ) {
    return {
      ...(includeSolution
        ? {
            answer: parseJson(row.answer, null),
            explanation: row.explanation,
            rubric: parseJson(row.rubric ?? '[]', []),
          }
        : {}),
      content: row.content,
      createdAt: row.createdAt,
      difficulty: row.difficulty,
      editorKind: row.editorKind,
      estimatedMinutes: row.estimatedMinutes ?? 2,
      id: row.id,
      knowledgePoint: row.knowledgePoint,
      options: parseJson<string[]>(row.options, []),
      points: row.points,
      status: row.status,
      title: row.title,
      type: row.type,
      updatedAt: row.updatedAt,
    };
  }

  private normalizeQuestionType(value: string | undefined): QuestionType {
    if (!QUESTION_TYPES.includes(value as QuestionType)) {
      throw new BadRequestException('不支持的题目类型');
    }
    return value as QuestionType;
  }

  private validateQuestionInput(input: QuestionInput) {
    const title = input.title?.trim();
    const type = this.normalizeQuestionType(input.type);
    const content = input.content?.trim() || title || '';
    if (!title) throw new BadRequestException('题目标题不能为空');
    const editorKind = input.editorKind?.trim().toLowerCase() ?? '';
    if (
      type === 'PROGRAMMING' &&
      !EDITOR_KINDS.includes(editorKind as EditorKind)
    ) {
      throw new BadRequestException(
        '编程题必须选择 Scratch、Python 或 C++ 环境',
      );
    }
    if (type !== 'PROGRAMMING' && editorKind) {
      throw new BadRequestException('仅编程题可以绑定代码编辑器');
    }
    return {
      answer: JSON.stringify(input.answer ?? null),
      content,
      difficulty: input.difficulty?.trim() || 'EASY',
      editorKind: type === 'PROGRAMMING' ? editorKind : '',
      explanation: input.explanation?.trim() ?? '',
      estimatedMinutes: Math.max(
        1,
        Math.min(240, Math.round(Number(input.estimatedMinutes) || 2)),
      ),
      knowledgePoint: input.knowledgePoint?.trim() ?? '',
      options: JSON.stringify(input.options ?? []),
      points: Math.max(1, Number(input.points) || 10),
      status: this.normalizeStatus(input.status, 'PUBLISHED'),
      title,
      type,
    };
  }

  async createQuestion(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    input: QuestionInput,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, input.tenantId);
    const tenantId = scope.isAdmin ? input.tenantId : scope.tenantId;
    if (!tenantId) throw new BadRequestException('请选择目标机构');
    const data = this.validateQuestionInput(input);
    const row = await this.prisma.question.create({
      data: {
        ...data,
        authorId: user.id,
        tenantId,
      },
      include: {
        workbookItems: {
          include: { workbook: { include: { package: true } } },
        },
      },
    });
    await this.audit(user, tenantId, 'question.create', row.id);
    return this.serializeQuestion(row);
  }

  async updateQuestion(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    questionId: string,
    input: QuestionInput,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, input.tenantId);
    const row = await this.prisma.question.findFirst({
      where: {
        id: questionId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
      include: {
        workbookItems: {
          include: { workbook: { include: { package: true } } },
        },
      },
    });
    if (!row) throw new NotFoundException('题目不存在');
    if (!this.canEdit(scope, row)) {
      throw new ForbiddenException('只能修改本人创建的题目');
    }
    const data = this.validateQuestionInput({
      ...input,
      answer:
        input.answer !== undefined ? input.answer : parseJson(row.answer, null),
      content: input.content ?? row.content,
      difficulty: input.difficulty ?? row.difficulty,
      editorKind: input.editorKind ?? row.editorKind,
      explanation: input.explanation ?? row.explanation,
      estimatedMinutes: input.estimatedMinutes ?? row.estimatedMinutes,
      knowledgePoint: input.knowledgePoint ?? row.knowledgePoint,
      options: input.options ?? parseJson<string[]>(row.options, []),
      points: input.points ?? row.points,
      status: input.status ?? row.status,
      title: input.title ?? row.title,
      type: input.type ?? row.type,
    });
    const updated = await this.prisma.question.update({
      data,
      where: { id: questionId },
      include: {
        workbookItems: {
          include: { workbook: { include: { package: true } } },
        },
      },
    });
    await this.audit(user, row.tenantId, 'question.update', questionId);
    return this.serializeQuestion(updated);
  }

  async archiveQuestion(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    questionId: string,
    tenantId?: string,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, tenantId);
    const row = await this.prisma.question.findFirst({
      where: {
        id: questionId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
    });
    if (!row) throw new NotFoundException('题目不存在');
    if (!this.canEdit(scope, row)) {
      throw new ForbiddenException('只能归档本人创建的题目');
    }
    await this.prisma.question.update({
      data: { status: 'ARCHIVED' },
      where: { id: questionId },
    });
    await this.audit(user, row.tenantId, 'question.archive', questionId);
    return { archived: true };
  }

  async listGrants(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    query: BankQuery = {},
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, query.tenantId);
    const grants = await this.prisma.questionPackageGrant.findMany({
      orderBy: { createdAt: 'desc' },
      where: {
        ...(query.tenantId && scope.isAdmin
          ? { tenantId: query.tenantId }
          : scope.tenantId
            ? { tenantId: scope.tenantId }
            : {}),
        ...(query.status && query.status !== 'ALL'
          ? { status: query.status }
          : { status: 'ACTIVE' }),
      },
    });
    const studentIds = grants
      .filter((item) => item.targetType === 'STUDENT')
      .map((item) => item.targetId);
    const classIds = grants
      .filter((item) => item.targetType === 'CLASS')
      .map((item) => item.targetId);
    const packageIds = grants.map((item) => item.packageId);
    const [users, classes, packages] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: studentIds } } }),
      this.prisma.classGroup.findMany({ where: { id: { in: classIds } } }),
      this.prisma.questionPackage.findMany({
        where: { id: { in: packageIds } },
      }),
    ]);
    const userName = new Map(users.map((item) => [item.id, item.name]));
    const className = new Map(classes.map((item) => [item.id, item.name]));
    const packageName = new Map(packages.map((item) => [item.id, item.title]));
    return grants.map((grant) => ({
      ...grant,
      packageTitle: packageName.get(grant.packageId) ?? '已删除练习包',
      targetName:
        grant.targetType === 'STUDENT'
          ? userName.get(grant.targetId)
          : className.get(grant.targetId),
    }));
  }

  async grantPackage(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    input: {
      allowExplanation?: boolean;
      expiresAt?: null | string;
      packageId?: string;
      targetIds?: string[];
      targetType?: string;
      tenantId?: string;
    },
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, input.tenantId);
    if (!input.packageId) throw new BadRequestException('请选择练习包');
    if (!['CLASS', 'STUDENT'].includes(input.targetType ?? '')) {
      throw new BadRequestException('授权对象类型无效');
    }
    const targetType = input.targetType as 'CLASS' | 'STUDENT';
    const targetIds = [...new Set(input.targetIds ?? [])].filter(Boolean);
    if (!targetIds.length) throw new BadRequestException('请选择授权对象');
    const pkg = await this.prisma.questionPackage.findFirst({
      where: {
        id: input.packageId,
        status: 'PUBLISHED',
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
    });
    if (!pkg) throw new NotFoundException('已发布练习包不存在');
    const validIds =
      targetType === 'STUDENT'
        ? (
            await this.prisma.membership.findMany({
              where: {
                role: 'STUDENT',
                status: 'ACTIVE',
                tenantId: pkg.tenantId,
                userId: { in: targetIds },
              },
            })
          ).map((item) => item.userId)
        : (
            await this.prisma.classGroup.findMany({
              where: {
                id: { in: targetIds },
                status: 'ACTIVE',
                tenantId: pkg.tenantId,
              },
            })
          ).map((item) => item.id);
    if (!validIds.length) throw new BadRequestException('授权对象无效');
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('授权日期格式无效');
    }
    await this.prisma.$transaction(
      validIds.map((targetId) =>
        this.prisma.questionPackageGrant.upsert({
          create: {
            allowExplanation: input.allowExplanation !== false,
            expiresAt,
            packageId: pkg.id,
            status: 'ACTIVE',
            targetId,
            targetType,
            teacherId: user.id,
            tenantId: pkg.tenantId,
          },
          update: {
            allowExplanation: input.allowExplanation !== false,
            expiresAt,
            status: 'ACTIVE',
          },
          where: {
            teacherId_packageId_targetType_targetId: {
              packageId: pkg.id,
              targetId,
              targetType,
              teacherId: user.id,
            },
          },
        }),
      ),
    );
    await this.audit(user, pkg.tenantId, 'question_package.grant', pkg.id, {
      targetIds: validIds,
      targetType,
    });
    return { count: validIds.length };
  }

  async revokeGrant(
    user: AuthenticatedUser,
    portal: 'ADMIN' | 'TEACHER',
    grantId: string,
    tenantId?: string,
  ) {
    const scope =
      portal === 'ADMIN'
        ? this.adminScope(user)
        : this.teacherScope(user, tenantId);
    const grant = await this.prisma.questionPackageGrant.findFirst({
      where: {
        id: grantId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
      },
    });
    if (!grant) throw new NotFoundException('授权记录不存在');
    await this.prisma.questionPackageGrant.update({
      data: { status: 'REVOKED' },
      where: { id: grantId },
    });
    await this.audit(user, grant.tenantId, 'question_package.revoke', grantId);
    return { revoked: true };
  }

  private async studentClassIds(scope: ActorScope) {
    const members = await this.prisma.classMember.findMany({
      where: {
        status: 'ACTIVE',
        studentId: scope.userId,
        tenantId: scope.tenantId,
      },
    });
    return members.map((item) => item.classId);
  }

  private async requireStudentPackage(scope: ActorScope, packageId: string) {
    const classIds = await this.studentClassIds(scope);
    const grants = await this.prisma.questionPackageGrant.findMany({
      where: {
        OR: [
          { targetId: scope.userId, targetType: 'STUDENT' },
          ...(classIds.length
            ? [{ targetId: { in: classIds }, targetType: 'CLASS' }]
            : []),
        ],
        packageId,
        status: 'ACTIVE',
        tenantId: scope.tenantId,
      },
    });
    const active = grants.filter(
      (item) => !item.expiresAt || item.expiresAt > new Date(),
    );
    if (!active.length) {
      throw new ForbiddenException('尚未获得该练习包的访问权限');
    }
    return {
      allowExplanation: active.some((item) => item.allowExplanation),
      grants: active,
    };
  }

  async startAttempt(
    user: AuthenticatedUser,
    workbookId: string,
    input: { fresh?: boolean } = {},
  ) {
    const scope = this.studentScope(user);
    const workbook = await this.prisma.practiceWorkbook.findFirst({
      include: {
        items: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' },
        },
        package: true,
      },
      where: {
        id: workbookId,
        status: 'PUBLISHED',
        tenantId: scope.tenantId,
      },
    });
    if (!workbook || workbook.package.status !== 'PUBLISHED') {
      throw new NotFoundException('练习册不存在或尚未发布');
    }
    const access = await this.requireStudentPackage(scope, workbook.packageId);
    const existing = await this.prisma.practiceAttempt.findFirst({
      orderBy: { startedAt: 'desc' },
      where: {
        status: 'IN_PROGRESS',
        studentId: scope.userId,
        workbookId,
      },
    });
    if (existing && !input.fresh) {
      return this.attemptDto(existing, access.allowExplanation);
    }
    const questions = workbook.items
      .map((item) => item.question)
      .filter((question) => question.status === 'PUBLISHED');
    if (!questions.length) {
      throw new ConflictException('练习册中还没有已发布题目');
    }
    const objectiveCount = questions.filter(
      (question) => question.type !== 'PROGRAMMING',
    ).length;
    const snapshot = questions.map((question) => ({
      ...this.safeQuestion(question, false),
      answerValue: parseJson(question.answer, null),
      explanation: question.explanation,
    }));
    const attempt = await this.prisma.practiceAttempt.create({
      data: {
        objectiveCount,
        packageId: workbook.packageId,
        questionSnapshot: JSON.stringify(snapshot),
        studentId: scope.userId,
        tenantId: workbook.tenantId,
        workbookId,
      },
    });
    return this.attemptDto(attempt, access.allowExplanation);
  }

  private attemptDto(
    attempt: {
      completedAt?: Date | null;
      id: string;
      objectiveCorrect: number;
      objectiveCount: number;
      questionSnapshot: string;
      score: null | number;
      startedAt: Date;
      status: string;
      workbookId: string;
    },
    allowExplanation: boolean,
  ) {
    const snapshot = parseJson<
      Array<{
        answerValue?: unknown;
        explanation?: string;
        id: string;
        [key: string]: unknown;
      }>
    >(attempt.questionSnapshot, []);
    return {
      allowExplanation,
      completedAt: attempt.completedAt,
      id: attempt.id,
      objectiveCorrect: attempt.objectiveCorrect,
      objectiveCount: attempt.objectiveCount,
      questions: snapshot.map(
        ({ answerValue, explanation, ...question }) => question,
      ),
      score: attempt.score,
      startedAt: attempt.startedAt,
      status: attempt.status,
      workbookId: attempt.workbookId,
    };
  }

  async getAttempt(user: AuthenticatedUser, attemptId: string) {
    const scope = this.studentScope(user);
    const attempt = await this.prisma.practiceAttempt.findFirst({
      where: { id: attemptId, studentId: scope.userId },
    });
    if (!attempt) throw new NotFoundException('练习记录不存在');
    const access = await this.requireStudentPackage(scope, attempt.packageId);
    const [answers, workbookRow, pkg] = await Promise.all([
      this.prisma.practiceAnswer.findMany({ where: { attemptId } }),
      this.prisma.practiceWorkbook.findUnique({
        where: { id: attempt.workbookId },
      }),
      this.prisma.questionPackage.findUnique({
        where: { id: attempt.packageId },
      }),
    ]);
    const questions = parseJson<Array<{ explanation?: string; id: string }>>(
      attempt.questionSnapshot,
      [],
    );
    return {
      ...this.attemptDto(attempt, access.allowExplanation),
      packageTitle: pkg?.title,
      workbookTitle: workbookRow?.title,
      answers: answers.map((answer) => ({
        answer: parseJson(answer.answer, null),
        completedAt: answer.completedAt,
        correct: answer.correct,
        explanation: access.allowExplanation
          ? (questions.find((item) => item.id === answer.questionId)
              ?.explanation ?? '')
          : '',
        pointsEarned: answer.pointsEarned,
        questionId: answer.questionId,
        submissionId: answer.submissionId,
      })),
    };
  }

  async answerAttempt(
    user: AuthenticatedUser,
    attemptId: string,
    input: { answer?: unknown; questionId?: string },
  ) {
    const scope = this.studentScope(user);
    const attempt = await this.prisma.practiceAttempt.findFirst({
      where: {
        id: attemptId,
        status: 'IN_PROGRESS',
        studentId: scope.userId,
      },
    });
    if (!attempt) throw new NotFoundException('练习记录不存在或已完成');
    if (!input.questionId) throw new BadRequestException('缺少题目');
    const access = await this.requireStudentPackage(scope, attempt.packageId);
    const snapshot = parseJson<
      Array<{
        answerValue: unknown;
        difficulty: string;
        explanation: string;
        id: string;
        points: number;
        type: string;
      }>
    >(attempt.questionSnapshot, []);
    const question = snapshot.find((item) => item.id === input.questionId);
    if (!question) throw new NotFoundException('题目不在本次练习中');
    if (question.type === 'PROGRAMMING') {
      throw new BadRequestException('编程题请通过作品提交接口完成');
    }
    const correct = sameAnswer(question.answerValue, input.answer);
    await this.prisma.practiceAnswer.upsert({
      create: {
        answer: JSON.stringify(input.answer ?? null),
        attemptId,
        correct,
        pointsEarned: correct ? question.points : 0,
        questionId: question.id,
        tenantId: attempt.tenantId,
      },
      update: {
        answer: JSON.stringify(input.answer ?? null),
        correct,
        pointsEarned: correct ? question.points : 0,
      },
      where: {
        attemptId_questionId: {
          attemptId,
          questionId: question.id,
        },
      },
    });
    const updated = await this.refreshAttempt(attempt.id);
    return {
      attempt: this.attemptDto(updated, access.allowExplanation),
      correct,
      explanation: access.allowExplanation ? question.explanation : '',
      explanationAvailable: access.allowExplanation,
    };
  }

  private async refreshAttempt(attemptId: string) {
    const attempt = await this.prisma.practiceAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('练习记录不存在');
    const questions = parseJson<
      Array<{ id: string; points: number; type: string }>
    >(attempt.questionSnapshot, []);
    const answers = await this.prisma.practiceAnswer.findMany({
      where: { attemptId },
    });
    const objective = answers.filter((answer) => {
      const question = questions.find((item) => item.id === answer.questionId);
      return question?.type !== 'PROGRAMMING';
    });
    const objectiveCorrect = objective.filter(
      (answer) => answer.correct,
    ).length;
    const complete = answers.length >= questions.length;
    const earnedPoints = answers.reduce(
      (sum, answer) => sum + (answer.pointsEarned ?? 0),
      0,
    );
    const totalPoints = questions.reduce(
      (sum, question) => sum + Number(question.points || 10),
      0,
    );
    return this.prisma.practiceAttempt.update({
      data: {
        completedAt: complete ? (attempt.completedAt ?? new Date()) : null,
        objectiveCorrect,
        objectiveCount: questions.filter(
          (question) => question.type !== 'PROGRAMMING',
        ).length,
        score:
          complete && totalPoints
            ? Math.round((earnedPoints / totalPoints) * 100)
            : null,
        status: complete ? 'COMPLETED' : 'IN_PROGRESS',
      },
      where: { id: attemptId },
    });
  }

  async submitProgrammingAnswer(
    user: AuthenticatedUser,
    attemptId: string,
    questionId: string,
  ) {
    const scope = this.studentScope(user);
    const attempt = await this.prisma.practiceAttempt.findFirst({
      where: {
        id: attemptId,
        status: 'IN_PROGRESS',
        studentId: scope.userId,
      },
    });
    if (!attempt) throw new NotFoundException('练习记录不存在或已完成');
    await this.requireStudentPackage(scope, attempt.packageId);
    const question = parseJson<
      Array<{
        editorKind: string;
        id: string;
        points: number;
        title: string;
        type: string;
      }>
    >(attempt.questionSnapshot, []).find((item) => item.id === questionId);
    if (!question || question.type !== 'PROGRAMMING') {
      throw new BadRequestException('不是有效的编程题');
    }
    const project = await this.prisma.project.findFirst({
      orderBy: { updatedAt: 'desc' },
      where: {
        ownerId: scope.userId,
        practiceAttemptId: attemptId,
        practiceQuestionId: questionId,
        status: 'ACTIVE',
      },
    });
    if (!project) {
      throw new ConflictException('请先在代码编辑器中保存作品');
    }
    const answer = await this.prisma.practiceAnswer.upsert({
      create: {
        answer: JSON.stringify({ projectId: project.id }),
        attemptId,
        correct: null,
        pointsEarned: 0,
        questionId,
        tenantId: attempt.tenantId,
      },
      update: {
        answer: JSON.stringify({ projectId: project.id }),
        correct: null,
        pointsEarned: 0,
      },
      where: { attemptId_questionId: { attemptId, questionId } },
    });
    const submission = await this.prisma.submission.create({
      data: {
        content: JSON.stringify({
          kind: project.kind,
          projectId: project.id,
          revision: project.revision,
        }),
        manualComment: '',
        maxScore: question.points || 10,
        practiceAttemptId: attemptId,
        practiceQuestionId: questionId,
        projectId: project.id,
        questionId,
        questionSnapshot: JSON.stringify(question),
        questionTitle: question.title,
        sourceType: 'PRACTICE',
        studentId: scope.userId,
        tenantId: attempt.tenantId,
      },
    });
    await this.prisma.practiceAnswer.update({
      data: { submissionId: submission.id },
      where: { id: answer.id },
    });
    const updated = await this.refreshAttempt(attemptId);
    return {
      attempt: this.attemptDto(updated, false),
      submissionId: submission.id,
    };
  }

  async attemptHistory(user: AuthenticatedUser, workbookId: string) {
    const scope = this.studentScope(user);
    const rows = await this.prisma.practiceAttempt.findMany({
      orderBy: { startedAt: 'desc' },
      where: {
        studentId: scope.userId,
        workbookId,
      },
    });
    return rows.map((row) => ({
      completedAt: row.completedAt,
      id: row.id,
      objectiveCorrect: row.objectiveCorrect,
      objectiveCount: row.objectiveCount,
      score: row.score,
      startedAt: row.startedAt,
      status: row.status,
    }));
  }

  private async audit(
    user: AuthenticatedUser,
    tenantId: null | string,
    action: string,
    targetId: string,
    detail: Record<string, unknown> = {},
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        actorId: user.id,
        detail: JSON.stringify(detail),
        targetId,
        targetType: 'QuestionBank',
        tenantId,
      },
    });
  }
}
