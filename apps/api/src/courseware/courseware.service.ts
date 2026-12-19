import type { MultipartFile } from '@fastify/multipart';
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { AuthenticatedUser } from '../platform/platform.types';
import type { CoursewareQuery } from './courseware.types';

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../prisma.service';
import {
  coursewareDetailFileIds,
  materializeCoursewareDetailHtml,
  normalizeCoursewareDetailHtml,
} from './courseware-detail-html';

const MAX_RESOURCE_BYTES =
  Number(process.env.MAX_UPLOAD_MB ?? 100) * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const documentExtensions = new Set([
  'csv',
  'doc',
  'docx',
  'md',
  'pdf',
  'ppt',
  'pptx',
  'txt',
  'xls',
  'xlsx',
]);
const imageExtensions = new Set(['gif', 'jpeg', 'jpg', 'png', 'webp']);
const audioExtensions = new Set(['m4a', 'mp3', 'ogg', 'wav']);
const videoExtensions = new Set(['mov', 'mp4', 'webm']);

function parseTags(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function kindForFile(name: string, mimeType: string) {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  if (mimeType.startsWith('image/') || imageExtensions.has(extension))
    return 'IMAGE';
  if (mimeType.startsWith('audio/') || audioExtensions.has(extension))
    return 'AUDIO';
  if (mimeType.startsWith('video/') || videoExtensions.has(extension))
    return 'VIDEO';
  if (
    documentExtensions.has(extension) ||
    mimeType.startsWith('text/') ||
    mimeType.includes('pdf') ||
    mimeType.includes('word') ||
    mimeType.includes('presentation') ||
    mimeType.includes('spreadsheet')
  ) {
    return 'DOCUMENT';
  }
  return null;
}

@Injectable()
export class CoursewareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private async accessibleCourseware(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.courseware.findFirst({
      where: { id, status: { not: 'DELETED' } },
    });
    if (!row) throw new NotFoundException('课件不存在');
    const membership = this.requireAnyMembership(user);
    if (['STUDENT'].includes(membership.role)) {
      if (row.status !== 'PUBLISHED') throw new NotFoundException('课件不存在');
      if (row.visibility !== 'PLATFORM') {
        const grant = await this.prisma.courseGrant.findFirst({
          where: {
            course: { section: { coursewareId: id } },
            studentId: user.id,
            tenantId: membership.organizationId,
            status: 'ACTIVE',
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
        });
        if (!grant) throw new ForbiddenException('没有收藏该课件的权限');
      }
    } else {
      await this.assertTeacherAccess(user, row);
    }
    return row;
  }

  private activeGrantWhere(courseId: string) {
    return {
      courseId,
      status: 'ACTIVE',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
  }

  private assertCanManage(
    user: AuthenticatedUser,
    row: { authorId: string; status: string; tenantId: string },
  ) {
    if (row.status === 'DELETED') throw new NotFoundException('课件不存在');
    const membership = user.memberships.find(
      (item) => item.organizationId === row.tenantId,
    );
    const moderate =
      membership &&
      ['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role) &&
      membership.organizationId === row.tenantId;
    if (row.authorId !== user.id && !moderate) {
      throw new ForbiddenException('只能维护自己创建的课件');
    }
  }

  private async assertStudentCourseAccess(
    userId: string,
    tenantId: string,
    courseId: string,
  ) {
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        status: 'ACTIVE',
        section: {
          courseware: { status: 'PUBLISHED' },
        },
      },
      include: { section: { include: { courseware: true } } },
    });
    if (!course) throw new NotFoundException('课程不存在');
    if (
      course.section.courseware.visibility === 'PLATFORM' &&
      course.section.courseware.status === 'PUBLISHED'
    ) {
      return course;
    }
    const grant = await this.prisma.courseGrant.findFirst({
      where: {
        courseId,
        studentId: userId,
        tenantId,
        status: 'ACTIVE',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
    if (!grant) throw new ForbiddenException('该课程尚未授权');
    return course;
  }

  private async assertTeacherAccess(
    user: AuthenticatedUser,
    row: {
      authorId: string;
      status: string;
      tenantId: string;
      visibility: string;
    },
  ) {
    const membership = this.requireStaff(user);
    const moderate =
      ['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role) &&
      row.tenantId === membership.organizationId;
    const visible =
      row.authorId === user.id ||
      moderate ||
      (row.status === 'PUBLISHED' &&
        ((row.visibility === 'ORG' &&
          row.tenantId === membership.organizationId) ||
          row.visibility === 'PLATFORM'));
    if (!visible) throw new ForbiddenException('没有访问该课件的权限');
  }

  private async authorNames(ids: string[]) {
    const authors = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, name: true },
    });
    return new Map(authors.map((item) => [item.id, item.name]));
  }

  private async manageableCourse(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.course.findFirst({
      where: { id, status: { not: 'DELETED' } },
      include: { section: { include: { courseware: true } } },
    });
    if (!row) throw new NotFoundException('课程不存在');
    this.assertCanManage(user, row.section.courseware);
    return row;
  }

  private async manageableCourseware(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.courseware.findFirst({
      where: { id, status: { not: 'DELETED' } },
    });
    if (!row) throw new NotFoundException('课件不存在');
    this.assertCanManage(user, row);
    return row;
  }

  private async manageableResource(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.courseResource.findFirst({
      where: { id, status: { not: 'DELETED' } },
      include: {
        course: { include: { section: { include: { courseware: true } } } },
      },
    });
    if (!row) throw new NotFoundException('资源不存在');
    this.assertCanManage(user, row.course.section.courseware);
    return row;
  }

  private async reorder(
    delegate: any,
    ids: string[],
    scope: Record<string, string>,
    errorMessage: string,
  ) {
    if (ids.length === 0) throw new BadRequestException('排序列表不能为空');
    const existing = await (delegate as any).findMany({
      where: { ...scope, id: { in: ids } },
      select: { id: true },
    });
    if (existing.length !== ids.length || new Set(ids).size !== ids.length) {
      throw new BadRequestException(errorMessage);
    }
    await this.prisma.$transaction(
      ids.map((id, sortOrder) =>
        (delegate as any).updateMany({
          data: { sortOrder },
          where: { ...scope, id },
        }),
      ),
    );
  }

  private requireAnyMembership(user: AuthenticatedUser) {
    const membership = user.memberships[0];
    if (!membership) throw new ForbiddenException('用户未加入机构');
    return membership;
  }

  private requireStaff(user: AuthenticatedUser) {
    const membership = user.memberships.find((item) =>
      ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role),
    );
    if (!membership) throw new ForbiddenException('需要教师权限');
    return membership;
  }

  private requireStudent(user: AuthenticatedUser) {
    const membership = user.memberships.find((item) => item.role === 'STUDENT');
    if (!membership) throw new ForbiddenException('需要学生权限');
    return membership;
  }

  private safeExternalUrl(value: string) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new BadRequestException('请输入有效的外部链接');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('外部链接只支持 HTTP 或 HTTPS');
    }
    return parsed.toString();
  }

  private async saveMultipart(
    user: AuthenticatedUser,
    part: MultipartFile,
    maxBytes: number,
    imagesOnly: boolean,
    scope = 'COURSEWARE',
  ) {
    const membership = this.requireStaff(user);
    const originalName = path.basename(part.filename || 'resource');
    const resourceKind = kindForFile(originalName, part.mimetype || '');
    if (!resourceKind || (imagesOnly && resourceKind !== 'IMAGE')) {
      throw new BadRequestException(
        imagesOnly ? '仅支持 JPG、PNG、GIF、WebP 图片' : '不支持该资源格式',
      );
    }
    const uploadDir = path.resolve(
      process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads',
    );
    const temporaryDir = path.join(uploadDir, '.incoming');
    await mkdir(temporaryDir, { recursive: true });
    const tempPath = path.join(
      temporaryDir,
      `${Date.now()}-${Math.random().toString(36).slice(2)}.part`,
    );
    const hash = createHash('sha256');
    let size = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.length;
        if (size > maxBytes) {
          callback(new PayloadTooLargeException('文件超过大小限制'));
          return;
        }
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    try {
      await pipeline(part.file, limiter, createWriteStream(tempPath));
      if (part.file.truncated) {
        throw new PayloadTooLargeException('文件超过大小限制');
      }
      const digest = hash.digest('hex');
      const safeName = originalName.replaceAll(/[^\w.-]+/g, '_');
      const storageKey = `${digest.slice(0, 2)}/${digest}-${safeName}`;
      const target = path.join(uploadDir, storageKey);
      await mkdir(path.dirname(target), { recursive: true });
      await (existsSync(target)
        ? unlink(tempPath).catch(() => undefined)
        : rename(tempPath, target));
      const asset = await this.prisma.storedFile.create({
        data: {
          mimeType: part.mimetype || 'application/octet-stream',
          originalName,
          ownerId: user.id,
          scope,
          size,
          storageKey,
          tenantId: membership.organizationId,
        },
      });
      return { ...asset, resourceKind };
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  }

  private async sectionForManagement(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.coursewareSection.findUnique({
      where: { id },
      include: { courseware: true },
    });
    if (!row) throw new NotFoundException('阶段不存在');
    this.assertCanManage(user, row.courseware);
    return row;
  }

  private async serializeCourseware(
    user: AuthenticatedUser,
    row: any,
    authorName: string | undefined,
    canModerate: boolean,
    includeSections = false,
    studentView = false,
  ) {
    const isPublic =
      row.visibility === 'PLATFORM' && row.status === 'PUBLISHED';
    const sections = await Promise.all(
      (row.sections ?? []).map(async (section: any) => {
        const courses = await Promise.all(
          (section.courses ?? [])
            .filter(
              (course: any) =>
                !studentView || isPublic || (course.grants ?? []).length > 0,
            )
            .map(async (course: any) => ({
              authorizedStudentCount: (course.grants ?? []).length,
              description: course.description,
              id: course.id,
              order: course.sortOrder,
              progress:
                studentView && course.progress?.length
                  ? course.progress[0].percent
                  : undefined,
              resources: await Promise.all(
                (course.resources ?? []).map((resource: any) =>
                  this.serializeResource(user, resource),
                ),
              ),
              title: course.title,
              visibleToStudent:
                isPublic ||
                (course.grants ?? []).some(
                  (grant: any) =>
                    grant.status === 'ACTIVE' &&
                    (!grant.expiresAt || grant.expiresAt > new Date()),
                ),
            })),
        );
        return {
          courses,
          id: section.id,
          order: section.sortOrder,
          title: section.title,
        };
      }),
    );
    const courses = sections.flatMap((section: any) => section.courses);
    const courseCount = courses.length;
    const resourceCount = courses.reduce(
      (total: number, course: any) => total + course.resources.length,
      0,
    );
    const coverUrl = row.coverFileId
      ? await this.signedFileUrl(user.id, row.coverFileId)
      : null;
    const slides = await Promise.all(
      (row.slides ?? []).map(async (slide: any) => ({
        altText: slide.altText,
        id: slide.id,
        order: slide.sortOrder,
        url: await this.signedFileUrl(user.id, slide.fileId),
      })),
    );
    const details = includeSections
      ? await this.materializeDetails(user, row)
      : undefined;
    return {
      authorName,
      canEdit:
        row.authorId === user.id ||
        (canModerate && row.tenantId === user.memberships[0]?.organizationId),
      courseCount,
      courseType: row.courseType,
      coverUrl,
      createdAt: row.createdAt?.toISOString?.(),
      description: row.description,
      ...(details === undefined ? {} : { details }),
      examCategory: row.examCategory,
      favorite: (row.favorites ?? []).length > 0,
      favoriteCount: row._count?.favorites ?? 0,
      id: row.id,
      level: row.level,
      published: row.status === 'PUBLISHED',
      resourceCount,
      ...(includeSections ? { sections } : {}),
      slides,
      subject: row.subject,
      tags: parseTags(row.tags),
      title: row.title,
      updatedAt: row.updatedAt?.toISOString?.(),
      visibility: row.visibility,
      visibleToStudent:
        isPublic || courses.some((course: any) => course.visibleToStudent),
    };
  }

  private detailImageScope(coursewareId: string) {
    return `COURSEWARE_DETAIL:${coursewareId}`;
  }

  private temporaryDetailImageScope(userId: string) {
    return `COURSEWARE_DETAIL_TEMP:${userId}`;
  }

  private async assertDetailImages(
    user: AuthenticatedUser,
    tenantId: string,
    html: string,
    coursewareId?: string,
  ) {
    const fileIds = coursewareDetailFileIds(html);
    if (fileIds.length === 0) return;
    const files = await this.prisma.storedFile.findMany({
      where: {
        id: { in: fileIds },
        OR: [
          ...(coursewareId
            ? [{ scope: this.detailImageScope(coursewareId) }]
            : []),
          {
            ownerId: user.id,
            scope: this.temporaryDetailImageScope(user.id),
          },
        ],
        status: 'ACTIVE',
        tenantId,
      },
      select: { id: true },
    });
    if (files.length !== fileIds.length) {
      throw new BadRequestException('课件详情包含无效图片，请重新上传');
    }
  }

  private async bindDetailImages(
    user: AuthenticatedUser,
    tenantId: string,
    coursewareId: string,
    html: string,
  ) {
    const fileIds = coursewareDetailFileIds(html);
    if (fileIds.length === 0) return;
    await this.prisma.storedFile.updateMany({
      data: { scope: this.detailImageScope(coursewareId) },
      where: {
        id: { in: fileIds },
        ownerId: user.id,
        scope: this.temporaryDetailImageScope(user.id),
        status: 'ACTIVE',
        tenantId,
      },
    });
  }

  private async materializeDetails(user: AuthenticatedUser, row: any) {
    const html = row.details ?? '';
    const fileIds = coursewareDetailFileIds(html);
    if (fileIds.length === 0) return html;
    const files = await this.prisma.storedFile.findMany({
      where: {
        id: { in: fileIds },
        scope: this.detailImageScope(row.id),
        status: 'ACTIVE',
        tenantId: row.tenantId,
      },
      select: { id: true },
    });
    const signedUrls = await Promise.all(
      files.map(
        async (file) =>
          [file.id, await this.signedFileUrl(user.id, file.id)] as const,
      ),
    );
    const urls = new Map(signedUrls);
    return materializeCoursewareDetailHtml(html, urls);
  }

  private async serializeResource(user: AuthenticatedUser, resource: any) {
    const file =
      resource.file ??
      (resource.fileId
        ? await this.prisma.storedFile.findUnique({
            where: { id: resource.fileId },
          })
        : null);
    let url: null | string = resource.externalUrl ?? null;
    if (resource.sourceType !== 'LINK' && resource.fileId) {
      url = await this.signedFileUrl(user.id, resource.fileId);
    }
    return {
      externalUrl: resource.externalUrl,
      id: resource.id,
      kind: resource.resourceKind,
      mimeType: file?.mimeType ?? null,
      name: resource.title,
      order: resource.sortOrder,
      size: file?.size ?? null,
      source: resource.sourceType,
      updatedAt: resource.updatedAt.toISOString(),
      url,
    };
  }

  private async signedFileUrl(userId: string, fileId: string) {
    const token = await this.jwt.signAsync(
      { fileId, purpose: 'courseware-file', sub: userId },
      { expiresIn: '1h' },
    );
    return `/api/v1/courseware-files/${fileId}?token=${encodeURIComponent(token)}`;
  }

  private studentAccessWhere(userId: string, tenantId: string) {
    return {
      OR: [
        { visibility: 'PLATFORM' },
        {
          tenantId,
          sections: {
            some: {
              courses: {
                some: {
                  status: 'ACTIVE',
                  grants: {
                    some: {
                      OR: [
                        { expiresAt: null },
                        { expiresAt: { gt: new Date() } },
                      ],
                      status: 'ACTIVE',
                      studentId: userId,
                    },
                  },
                },
              },
            },
          },
        },
      ],
    };
  }

  private studentInclude(userId: string): any {
    return {
      _count: { select: { favorites: true } },
      favorites: { where: { userId }, select: { id: true } },
      sections: {
        orderBy: { sortOrder: 'asc' },
        include: {
          courses: {
            orderBy: { sortOrder: 'asc' },
            where: { status: 'ACTIVE' },
            include: {
              grants: {
                where: {
                  studentId: userId,
                  status: 'ACTIVE',
                  OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                },
              },
              progress: { where: { userId } },
              resources: {
                orderBy: { sortOrder: 'asc' },
                where: { status: 'ACTIVE' },
              },
            },
          },
        },
      },
      slides: { orderBy: { sortOrder: 'asc' } },
    };
  }

  private teacherAccessWhere(
    user: AuthenticatedUser,
    tenantId: string,
    canModerate: boolean,
  ) {
    return {
      OR: [
        { authorId: user.id },
        ...(canModerate ? [{ tenantId }] : []),
        { status: 'PUBLISHED', visibility: 'ORG', tenantId },
        { status: 'PUBLISHED', visibility: 'PLATFORM' },
      ],
    };
  }

  private teacherInclude(userId: string): any {
    return {
      _count: { select: { favorites: true } },
      favorites: { where: { userId }, select: { id: true } },
      sections: {
        orderBy: { sortOrder: 'asc' },
        include: {
          courses: {
            orderBy: { sortOrder: 'asc' },
            where: { status: { not: 'DELETED' } },
            include: {
              grants: {
                where: {
                  status: 'ACTIVE',
                  OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                },
              },
              resources: {
                orderBy: { sortOrder: 'asc' },
                where: { status: 'ACTIVE' },
              },
            },
          },
        },
      },
      slides: { orderBy: { sortOrder: 'asc' } },
    };
  }

  private validateCourseType(value?: string) {
    if (value && !['EXAM_PAPER', 'SYSTEM_LESSON'].includes(value)) {
      throw new BadRequestException('课件类型无效');
    }
  }

  private validateVisibility(value: string) {
    if (!['ORG', 'PLATFORM', 'PRIVATE'].includes(value)) {
      throw new BadRequestException('可见范围无效');
    }
  }

  async addLink(
    user: AuthenticatedUser,
    courseId: string,
    input: { kind?: string; title: string; url: string },
  ) {
    const course = await this.manageableCourse(user, courseId);
    if (!input.title?.trim()) throw new BadRequestException('资源名称不能为空');
    const kind =
      input.kind && ['AUDIO', 'LINK', 'VIDEO'].includes(input.kind)
        ? input.kind
        : 'LINK';
    const url = this.safeExternalUrl(input.url);
    const count = await this.prisma.courseResource.count({
      where: { courseId, status: 'ACTIVE' },
    });
    const row = await this.prisma.courseResource.create({
      data: {
        courseId,
        externalUrl: url,
        resourceKind: kind,
        sortOrder: count,
        sourceType: 'LINK',
        tenantId: course.tenantId,
        title: input.title.trim(),
      },
    });
    return this.serializeResource(user, row);
  }

  async courseAuthorizations(user: AuthenticatedUser, courseId: string) {
    const course = await this.manageableCourse(user, courseId);
    const grants = await this.prisma.courseGrant.findMany({
      where: this.activeGrantWhere(courseId),
    });
    return {
      courseId,
      courseTitle: course.title,
      studentIds: [...new Set(grants.map((item) => item.studentId))],
    };
  }

  async create(
    user: AuthenticatedUser,
    input: {
      courseType?: string;
      description?: string;
      details?: string;
      examCategory?: string;
      level?: string;
      subject: string;
      tags?: string[];
      title: string;
      visibility?: string;
    },
  ) {
    const membership = this.requireStaff(user);
    if (!input.title?.trim()) throw new BadRequestException('课件名称不能为空');
    if (!input.subject?.trim()) throw new BadRequestException('请选择科目');
    this.validateCourseType(input.courseType);
    this.validateVisibility(input.visibility ?? 'PRIVATE');
    const details = normalizeCoursewareDetailHtml(input.details ?? '');
    await this.assertDetailImages(user, membership.organizationId, details);
    const courseware = await this.prisma.courseware.create({
      data: {
        authorId: user.id,
        courseType: input.courseType ?? 'SYSTEM_LESSON',
        description: input.description?.trim() ?? '',
        details,
        examCategory: input.examCategory?.trim() ?? '',
        level: input.level?.trim() || '基础',
        sections: {
          create: {
            sortOrder: 0,
            tenantId: membership.organizationId,
            title: '课程目录',
          },
        },
        subject: input.subject.trim(),
        tags: JSON.stringify(input.tags ?? []),
        tenantId: membership.organizationId,
        title: input.title.trim(),
        visibility: input.visibility ?? 'PRIVATE',
      },
    });
    await this.bindDetailImages(
      user,
      membership.organizationId,
      courseware.id,
      details,
    );
    return { id: courseware.id, title: courseware.title };
  }

  async createCourse(
    user: AuthenticatedUser,
    sectionId: string,
    input: { description?: string; title: string },
  ) {
    const section = await this.sectionForManagement(user, sectionId);
    if (!input.title?.trim()) throw new BadRequestException('课程名称不能为空');
    const count = await this.prisma.course.count({
      where: { sectionId, status: { not: 'DELETED' } },
    });
    return this.prisma.course.create({
      data: {
        description: input.description?.trim() ?? '',
        sectionId,
        sortOrder: count,
        tenantId: section.tenantId,
        title: input.title.trim(),
      },
    });
  }

  async createSection(
    user: AuthenticatedUser,
    coursewareId: string,
    title: string,
  ) {
    const courseware = await this.manageableCourseware(user, coursewareId);
    if (!title?.trim()) throw new BadRequestException('阶段名称不能为空');
    const count = await this.prisma.coursewareSection.count({
      where: { coursewareId },
    });
    return this.prisma.coursewareSection.create({
      data: {
        coursewareId,
        sortOrder: count,
        tenantId: courseware.tenantId,
        title: title.trim(),
      },
    });
  }

  async deleteCourse(user: AuthenticatedUser, id: string) {
    await this.manageableCourse(user, id);
    await this.prisma.course.update({
      data: { status: 'DELETED' },
      where: { id },
    });
    return { deleted: true };
  }

  async deleteCourseware(user: AuthenticatedUser, id: string) {
    await this.manageableCourseware(user, id);
    await this.prisma.courseware.update({
      data: { status: 'DELETED' },
      where: { id },
    });
    return { deleted: true };
  }

  async deleteResource(user: AuthenticatedUser, id: string) {
    await this.manageableResource(user, id);
    await this.prisma.courseResource.update({
      data: { status: 'DELETED' },
      where: { id },
    });
    return { deleted: true };
  }

  async deleteSection(user: AuthenticatedUser, id: string) {
    const section = await this.sectionForManagement(user, id);
    const count = await this.prisma.coursewareSection.count({
      where: { coursewareId: section.coursewareId },
    });
    if (count <= 1) throw new ConflictException('课件至少需要保留一个阶段');
    const courseCount = await this.prisma.course.count({
      where: { sectionId: id, status: { not: 'DELETED' } },
    });
    if (courseCount)
      throw new ConflictException('请先删除或移动该阶段中的课程');
    await this.prisma.coursewareSection.delete({ where: { id } });
    return { deleted: true };
  }

  async deleteSlide(user: AuthenticatedUser, id: string) {
    const slide = await this.prisma.coursewareSlide.findUnique({
      where: { id },
    });
    if (!slide) throw new NotFoundException('介绍图片不存在');
    await this.manageableCourseware(user, slide.coursewareId);
    await this.prisma.coursewareSlide.delete({ where: { id } });
    return { deleted: true };
  }

  async listAdmin(user: AuthenticatedUser) {
    if (user.platformRole !== 'ADMIN') {
      throw new ForbiddenException('仅平台管理员可以访问');
    }
    const rows = await this.prisma.courseware.findMany({
      orderBy: { updatedAt: 'desc' },
      where: { status: { not: 'DELETED' } },
      include: {
        sections: {
          include: {
            courses: {
              where: { status: 'ACTIVE' },
              select: { id: true },
            },
          },
        },
      },
    });
    const organizations = await this.prisma.organization.findMany({
      select: { id: true, name: true },
    });
    const orgMap = new Map(organizations.map((item) => [item.id, item.name]));
    return rows.map((row) => ({
      courseCount: row.sections.reduce(
        (total, section) => total + section.courses.length,
        0,
      ),
      id: row.id,
      organizationName: orgMap.get(row.tenantId),
      published: row.status === 'PUBLISHED',
      status: row.status,
      subject: row.subject,
      title: row.title,
      visibility: row.visibility,
    }));
  }

  async listStudent(user: AuthenticatedUser, query: CoursewareQuery) {
    const membership = this.requireStudent(user);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(60, Math.max(1, Number(query.pageSize) || 24));
    const where: any = {
      AND: [
        { status: 'PUBLISHED' },
        this.studentAccessWhere(user.id, membership.organizationId),
        ...(query.favorite === 'true'
          ? [{ favorites: { some: { userId: user.id } } }]
          : []),
        ...(query.subject && query.subject !== '全部'
          ? [{ subject: query.subject }]
          : []),
        ...(query.competition && query.competition !== '全部'
          ? [{ examCategory: query.competition }]
          : []),
        ...(query.keyword?.trim()
          ? [
              {
                OR: [
                  { title: { contains: query.keyword.trim() } },
                  { description: { contains: query.keyword.trim() } },
                ],
              },
            ]
          : []),
      ],
    };
    const [total, rows] = await Promise.all([
      this.prisma.courseware.count({ where }),
      this.prisma.courseware.findMany({
        orderBy: { publishedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
        include: this.studentInclude(user.id),
      }),
    ]);
    const authors = await this.authorNames(rows.map((row) => row.authorId));
    return {
      items: await Promise.all(
        rows.map((row) =>
          this.serializeCourseware(
            user,
            row,
            authors.get(row.authorId),
            false,
            false,
            true,
          ),
        ),
      ),
      page,
      pageSize,
      total,
    };
  }

  async listTeacher(user: AuthenticatedUser, query: CoursewareQuery) {
    const membership = this.requireStaff(user);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(60, Math.max(1, Number(query.pageSize) || 24));
    const canModerate = ['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role);
    const access = this.teacherAccessWhere(
      user,
      membership.organizationId,
      canModerate,
    );
    const where: any = {
      AND: [
        access,
        { status: { not: 'DELETED' } },
        ...(query.scope === 'mine' ? [{ authorId: user.id }] : []),
        ...(query.favorite === 'true'
          ? [{ favorites: { some: { userId: user.id } } }]
          : []),
        ...(query.subject && query.subject !== '全部'
          ? [{ subject: query.subject }]
          : []),
        ...(query.type && query.type !== '全部'
          ? [{ courseType: query.type }]
          : []),
        ...(query.competition && query.competition !== '全部'
          ? [{ examCategory: query.competition }]
          : []),
        ...(query.keyword?.trim()
          ? [
              {
                OR: [
                  { title: { contains: query.keyword.trim() } },
                  { description: { contains: query.keyword.trim() } },
                ],
              },
            ]
          : []),
      ],
    };
    const [total, rows] = await Promise.all([
      this.prisma.courseware.count({ where }),
      this.prisma.courseware.findMany({
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
        include: this.teacherInclude(user.id),
      }),
    ]);
    const authors = await this.authorNames(rows.map((row) => row.authorId));
    return {
      items: await Promise.all(
        rows.map((row) =>
          this.serializeCourseware(
            user,
            row,
            authors.get(row.authorId),
            canModerate,
            false,
          ),
        ),
      ),
      page,
      pageSize,
      total,
    };
  }

  async orderCourses(
    user: AuthenticatedUser,
    sectionId: string,
    ids: string[],
  ) {
    await this.sectionForManagement(user, sectionId);
    await this.reorder(
      this.prisma.course,
      ids,
      { sectionId },
      '课程排序数据不完整',
    );
    return { ordered: true };
  }

  async orderResources(
    user: AuthenticatedUser,
    courseId: string,
    ids: string[],
  ) {
    await this.manageableCourse(user, courseId);
    await this.reorder(
      this.prisma.courseResource,
      ids,
      { courseId },
      '资源排序数据不完整',
    );
    return { ordered: true };
  }

  async orderSections(
    user: AuthenticatedUser,
    coursewareId: string,
    ids: string[],
  ) {
    await this.manageableCourseware(user, coursewareId);
    await this.reorder(
      this.prisma.coursewareSection,
      ids,
      { coursewareId },
      '阶段排序数据不完整',
    );
    return { ordered: true };
  }

  async orderSlides(user: AuthenticatedUser, id: string, ids: string[]) {
    await this.manageableCourseware(user, id);
    await this.reorder(
      this.prisma.coursewareSlide,
      ids,
      { coursewareId: id },
      '介绍图片排序数据不完整',
    );
    return { ordered: true };
  }

  async replaceResource(
    user: AuthenticatedUser,
    id: string,
    request: FastifyRequest,
  ) {
    const resource = await this.manageableResource(user, id);
    if (resource.sourceType !== 'UPLOAD') {
      throw new BadRequestException('外链资源不能替换文件');
    }
    const part = await request.file();
    if (!part) throw new BadRequestException('请选择资源文件');
    const asset = await this.saveMultipart(
      user,
      part,
      MAX_RESOURCE_BYTES,
      false,
    );
    const row = await this.prisma.courseResource.update({
      data: {
        fileId: asset.id,
        resourceKind: asset.resourceKind,
        title: path.parse(part.filename).name,
      },
      where: { id },
    });
    const file = await this.prisma.storedFile.findUniqueOrThrow({
      where: { id: asset.id },
    });
    return this.serializeResource(user, { ...row, file });
  }

  async resourceAccessUrl(user: AuthenticatedUser, id: string) {
    const resource = await this.prisma.courseResource.findFirst({
      where: { id, status: 'ACTIVE' },
      include: {
        course: { include: { section: { include: { courseware: true } } } },
      },
    });
    if (!resource) throw new NotFoundException('资源不存在');
    if (resource.externalUrl)
      return { kind: 'EXTERNAL', url: resource.externalUrl };
    if (!resource.fileId) throw new NotFoundException('资源文件不存在');
    const courseware = resource.course.section.courseware;
    const membership = this.requireAnyMembership(user);
    const isStaff = ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(
      membership.role,
    );
    await (isStaff
      ? this.assertTeacherAccess(user, courseware)
      : this.assertStudentCourseAccess(
          user.id,
          membership.organizationId,
          resource.courseId,
        ));
    return {
      kind: 'FILE',
      url: await this.signedFileUrl(user.id, resource.fileId),
    };
  }

  async serveFile(
    fileId: string,
    token: string,
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    let payload: { fileId?: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('文件访问地址已失效');
    }
    if (payload.purpose !== 'courseware-file' || payload.fileId !== fileId) {
      throw new UnauthorizedException('文件访问地址无效');
    }
    const asset = await this.prisma.storedFile.findFirst({
      where: { id: fileId, status: 'ACTIVE' },
    });
    if (!asset) throw new NotFoundException('文件不存在');
    const uploadDir = path.resolve(
      process.env.UPLOAD_DIR ?? 'D:/stem86/data/uploads',
    );
    const target = path.resolve(uploadDir, asset.storageKey);
    if (!target.startsWith(`${uploadDir}${path.sep}`) || !existsSync(target)) {
      throw new NotFoundException('文件不存在');
    }
    const info = await stat(target);
    const range = request.headers.range;
    reply.header('Accept-Ranges', 'bytes');
    reply.header('Cache-Control', 'private, max-age=300');
    reply.type(asset.mimeType);
    reply.header(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`,
    );
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) return reply.code(416).send();
      const start = Number(match[1] || 0);
      const end = Math.min(Number(match[2] || info.size - 1), info.size - 1);
      if (start > end || start >= info.size) {
        reply.header('Content-Range', `bytes */${info.size}`);
        return reply.code(416).send();
      }
      reply.code(206);
      reply.header('Content-Range', `bytes ${start}-${end}/${info.size}`);
      reply.header('Content-Length', end - start + 1);
      return reply.send(createReadStream(target, { end, start }));
    }
    reply.header('Content-Length', info.size);
    return reply.send(createReadStream(target));
  }

  async setCourseAuthorizations(
    user: AuthenticatedUser,
    courseId: string,
    studentIds: string[],
  ) {
    const course = await this.manageableCourse(user, courseId);
    const ids = [...new Set(studentIds)];
    const students =
      ids.length > 0
        ? await this.prisma.membership.findMany({
            where: {
              role: 'STUDENT',
              status: 'ACTIVE',
              tenantId: course.tenantId,
              userId: { in: ids },
            },
          })
        : [];
    if (students.length !== ids.length) {
      throw new BadRequestException('授权名单中包含无效学生');
    }
    await this.prisma.$transaction(
      ids.map((studentId) =>
        this.prisma.courseGrant.upsert({
          create: {
            courseId,
            studentId,
            teacherId: user.id,
            tenantId: course.tenantId,
          },
          update: { status: 'ACTIVE' },
          where: {
            teacherId_studentId_courseId: {
              courseId,
              studentId,
              teacherId: user.id,
            },
          },
        }),
      ),
    );
    await this.prisma.courseGrant.updateMany({
      data: { status: 'REVOKED' },
      where: {
        courseId,
        teacherId: user.id,
        studentId: { notIn: ids },
      },
    });
    return { courseId, studentIds: ids };
  }

  async setFavorite(
    user: AuthenticatedUser,
    coursewareId: string,
    favorite: boolean,
  ) {
    await this.accessibleCourseware(user, coursewareId);
    const membership = user.memberships[0];
    if (!membership) throw new ForbiddenException('用户未加入机构');
    await (favorite
      ? this.prisma.coursewareFavorite.upsert({
          create: {
            coursewareId,
            tenantId: membership.organizationId,
            userId: user.id,
          },
          update: {},
          where: {
            coursewareId_userId: { coursewareId, userId: user.id },
          },
        })
      : this.prisma.coursewareFavorite.deleteMany({
          where: { coursewareId, userId: user.id },
        }));
    const count = await this.prisma.coursewareFavorite.count({
      where: { coursewareId },
    });
    return { favorite, favoriteCount: count };
  }

  async studentDetail(user: AuthenticatedUser, id: string) {
    const membership = this.requireStudent(user);
    const row = await this.prisma.courseware.findFirst({
      where: {
        AND: [
          { id, status: 'PUBLISHED' },
          this.studentAccessWhere(user.id, membership.organizationId),
        ],
      },
      include: this.studentInclude(user.id),
    });
    if (!row) throw new NotFoundException('课件不存在');
    const authors = await this.authorNames([row.authorId]);
    return this.serializeCourseware(
      user,
      row,
      authors.get(row.authorId),
      false,
      true,
      true,
    );
  }

  async teacherDetail(user: AuthenticatedUser, id: string) {
    const membership = this.requireStaff(user);
    const canModerate = ['ORG_ADMIN', 'ORG_OWNER'].includes(membership.role);
    const row = await this.prisma.courseware.findFirst({
      where: {
        AND: [
          { id, status: { not: 'DELETED' } },
          this.teacherAccessWhere(user, membership.organizationId, canModerate),
        ],
      },
      include: this.teacherInclude(user.id),
    });
    if (!row) throw new NotFoundException('课件不存在');
    const authors = await this.authorNames([row.authorId]);
    return this.serializeCourseware(
      user,
      row,
      authors.get(row.authorId),
      canModerate,
      true,
    );
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    input: {
      courseType?: string;
      description?: string;
      details?: string;
      examCategory?: string;
      level?: string;
      subject?: string;
      tags?: string[];
      title?: string;
    },
  ) {
    const courseware = await this.manageableCourseware(user, id);
    this.validateCourseType(input.courseType);
    if (input.title !== undefined && !input.title.trim()) {
      throw new BadRequestException('课件名称不能为空');
    }
    const details =
      input.details === undefined
        ? undefined
        : normalizeCoursewareDetailHtml(input.details);
    if (details !== undefined) {
      await this.assertDetailImages(
        user,
        courseware.tenantId,
        details,
        courseware.id,
      );
    }
    const row = await this.prisma.courseware.update({
      data: {
        ...(input.courseType ? { courseType: input.courseType } : {}),
        ...(input.description === undefined
          ? {}
          : { description: input.description.trim() }),
        ...(details === undefined ? {} : { details }),
        ...(input.examCategory === undefined
          ? {}
          : { examCategory: input.examCategory.trim() }),
        ...(input.level ? { level: input.level.trim() } : {}),
        ...(input.subject ? { subject: input.subject.trim() } : {}),
        ...(input.tags ? { tags: JSON.stringify(input.tags) } : {}),
        ...(input.title ? { title: input.title.trim() } : {}),
      },
      where: { id },
    });
    if (details !== undefined) {
      await this.bindDetailImages(
        user,
        courseware.tenantId,
        courseware.id,
        details,
      );
    }
    return { id: row.id, title: row.title };
  }

  async uploadDetailImage(user: AuthenticatedUser, request: FastifyRequest) {
    const part = await request.file();
    if (!part) throw new BadRequestException('请选择详情图片');
    const asset = await this.saveMultipart(
      user,
      part,
      MAX_IMAGE_BYTES,
      true,
      this.temporaryDetailImageScope(user.id),
    );
    return {
      fileId: asset.id,
      url: await this.signedFileUrl(user.id, asset.id),
    };
  }

  async updateAdminStatus(user: AuthenticatedUser, id: string, status: string) {
    if (user.platformRole !== 'ADMIN') {
      throw new ForbiddenException('仅平台管理员可以访问');
    }
    if (!['DELETED', 'DRAFT', 'PUBLISHED'].includes(status)) {
      throw new BadRequestException('课件状态无效');
    }
    await this.prisma.courseware.update({
      data: {
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        status,
      },
      where: { id },
    });
    return { status };
  }

  async updateCourse(
    user: AuthenticatedUser,
    id: string,
    input: { description?: string; title?: string },
  ) {
    await this.manageableCourse(user, id);
    if (input.title !== undefined && !input.title.trim()) {
      throw new BadRequestException('课程名称不能为空');
    }
    return this.prisma.course.update({
      data: {
        ...(input.description === undefined
          ? {}
          : { description: input.description.trim() }),
        ...(input.title ? { title: input.title.trim() } : {}),
      },
      where: { id },
    });
  }

  async updateProgress(
    user: AuthenticatedUser,
    courseId: string,
    percent: number,
  ) {
    const membership = this.requireStudent(user);
    await this.assertStudentCourseAccess(
      user.id,
      membership.organizationId,
      courseId,
    );
    const normalized = Math.min(100, Math.max(0, Math.round(percent)));
    const row = await this.prisma.courseProgress.upsert({
      create: {
        completedAt: normalized === 100 ? new Date() : null,
        courseId,
        percent: normalized,
        tenantId: membership.organizationId,
        userId: user.id,
      },
      update: {
        completedAt: normalized === 100 ? new Date() : null,
        percent: normalized,
      },
      where: { userId_courseId: { courseId, userId: user.id } },
    });
    return { completedAt: row.completedAt, percent: row.percent };
  }

  async updateResource(
    user: AuthenticatedUser,
    id: string,
    input: { kind?: string; title?: string; url?: string },
  ) {
    const resource = await this.manageableResource(user, id);
    if (input.title !== undefined && !input.title.trim()) {
      throw new BadRequestException('资源名称不能为空');
    }
    let resourceKind = input.kind;
    if (input.kind) {
      const allowed =
        resource.sourceType === 'LINK'
          ? ['AUDIO', 'LINK', 'VIDEO']
          : ['AUDIO', 'DOCUMENT', 'IMAGE', 'VIDEO'];
      if (!allowed.includes(input.kind)) {
        throw new BadRequestException('资源类型无效');
      }
      resourceKind = input.kind;
    }
    const row = await this.prisma.courseResource.update({
      data: {
        ...(resourceKind ? { resourceKind } : {}),
        ...(input.title ? { title: input.title.trim() } : {}),
        ...(input.url ? { externalUrl: this.safeExternalUrl(input.url) } : {}),
      },
      where: { id },
    });
    const file =
      row.fileId === null
        ? null
        : await this.prisma.storedFile.findUnique({
            where: { id: row.fileId },
          });
    return this.serializeResource(user, { ...row, file });
  }

  async updateSection(user: AuthenticatedUser, id: string, title: string) {
    const section = await this.sectionForManagement(user, id);
    if (!title?.trim()) throw new BadRequestException('阶段名称不能为空');
    return this.prisma.coursewareSection.update({
      data: { title: title.trim() },
      where: { id: section.id },
    });
  }

  async updateVisibility(
    user: AuthenticatedUser,
    id: string,
    input: { published?: boolean; visibility?: string },
  ) {
    const row = await this.manageableCourseware(user, id);
    if (input.visibility) this.validateVisibility(input.visibility);
    const visibility = input.visibility ?? row.visibility;
    const published =
      input.published ??
      (input.visibility ? row.status === 'PUBLISHED' : false);
    const updated = await this.prisma.courseware.update({
      data: {
        publishedAt: published ? (row.publishedAt ?? new Date()) : null,
        status: published ? 'PUBLISHED' : 'DRAFT',
        visibility,
      },
      where: { id },
    });
    return {
      published: updated.status === 'PUBLISHED',
      visibility: updated.visibility,
    };
  }

  async uploadCover(
    user: AuthenticatedUser,
    id: string,
    request: FastifyRequest,
  ) {
    await this.manageableCourseware(user, id);
    const part = await request.file();
    if (!part) throw new BadRequestException('请选择封面图片');
    const asset = await this.saveMultipart(user, part, MAX_IMAGE_BYTES, true);
    await this.prisma.courseware.update({
      data: { coverFileId: asset.id },
      where: { id },
    });
    return {
      fileId: asset.id,
      url: await this.signedFileUrl(user.id, asset.id),
    };
  }

  async uploadResource(
    user: AuthenticatedUser,
    courseId: string,
    request: FastifyRequest,
  ) {
    const course = await this.manageableCourse(user, courseId);
    const part = await request.file();
    if (!part) throw new BadRequestException('请选择资源文件');
    const asset = await this.saveMultipart(
      user,
      part,
      MAX_RESOURCE_BYTES,
      false,
    );
    const kind = asset.resourceKind;
    const count = await this.prisma.courseResource.count({
      where: { courseId, status: 'ACTIVE' },
    });
    const row = await this.prisma.courseResource.create({
      data: {
        courseId,
        fileId: asset.id,
        resourceKind: kind,
        sortOrder: count,
        sourceType: 'UPLOAD',
        tenantId: course.tenantId,
        title: path.parse(part.filename).name,
      },
    });
    const assetRow = await this.prisma.storedFile.findUniqueOrThrow({
      where: { id: asset.id },
    });
    return this.serializeResource(user, { ...row, file: assetRow });
  }

  async uploadSlide(
    user: AuthenticatedUser,
    id: string,
    request: FastifyRequest,
  ) {
    const courseware = await this.manageableCourseware(user, id);
    const count = await this.prisma.coursewareSlide.count({
      where: { coursewareId: id },
    });
    if (count >= 10) {
      throw new ConflictException('介绍幻灯片最多 10 张');
    }
    const part = await request.file();
    if (!part) throw new BadRequestException('请选择介绍图片');
    const asset = await this.saveMultipart(user, part, MAX_IMAGE_BYTES, true);
    const slide = await this.prisma.coursewareSlide.create({
      data: {
        altText: path.parse(part.filename).name,
        coursewareId: id,
        fileId: asset.id,
        sortOrder: count,
        tenantId: courseware.tenantId,
      },
    });
    return {
      altText: slide.altText,
      id: slide.id,
      order: slide.sortOrder,
      url: await this.signedFileUrl(user.id, slide.fileId),
    };
  }
}
