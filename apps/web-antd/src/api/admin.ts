import { requestClient } from '#/api/request';

export interface AdminStats {
  activeExams: number;
  courses: number;
  organizations: number;
  projects: number;
  questions: number;
  students: number;
  teachers: number;
  users: number;
}

export interface AdminOrganization {
  allowedEditors: string;
  createdAt: string;
  id: string;
  members: number;
  name: string;
  slug: string;
  status: string;
}

export interface AdminUser {
  createdAt: string;
  id: string;
  memberships: Array<{ organizationName?: string; role: string }>;
  name: string;
  phone: string;
  platformRole: string;
  status: string;
}

export interface AdminCourseware {
  courseCount: number;
  id: string;
  organizationName?: string;
  published: boolean;
  status: string;
  subject: string;
  title: string;
  visibility: string;
}

export interface AdminQuestion {
  answer: unknown;
  content: string;
  difficulty: string;
  editorKind: string;
  explanation: string;
  id: string;
  knowledgePoint: string;
  organizationName?: string;
  options: string[];
  packageUsage: Array<{ id: string; subject: string; title: string }>;
  points: number;
  status: string;
  title: string;
  type: string;
}

export interface AdminQuestionCategory {
  children: AdminQuestionCategory[];
  id: string;
  name: string;
  parentId?: null | string;
  path: string;
  sortOrder: number;
  status: string;
}

export interface AdminQuestionPackage {
  canEdit?: boolean;
  categories: Array<{ id: string; name: string; path: string }>;
  coverUrl?: null | string;
  description: string;
  examCategory: string;
  id: string;
  levels: string[];
  questionCount: number;
  status: string;
  subject: string;
  tenantId: string;
  title: string;
  updatedAt: string;
  workbookCount: number;
  workbooks: AdminPracticeWorkbook[];
  year: number;
}

export interface AdminPracticeWorkbook {
  id: string;
  packageId: string;
  questionCount: number;
  status: string;
  title: string;
}

export interface AdminWorkbookDetail extends AdminPracticeWorkbook {
  description: string;
  items: AdminQuestion[];
  packageTitle: string;
}

export interface AdminQuestionBankMeta {
  categories: AdminQuestionCategory[];
  examCategories: string[];
  levels: string[];
  subjects: string[];
  years: number[];
}

export interface AdminExam {
  durationMinutes: number;
  id: string;
  kind: string;
  mode: string;
  organizationName?: string;
  questionCount: number;
  status: string;
  title: string;
}

export interface AdminAuditLog {
  action: string;
  actorName?: string;
  createdAt: string;
  id: string;
  targetId: string;
  targetType: string;
}

export interface SystemHealth {
  database: boolean;
  judge0: boolean;
  redis: boolean;
  storage: {
    configured: string;
    exists: boolean;
  };
  timestamp: string;
}

export const getAdminStats = () =>
  requestClient.get<AdminStats>('/v1/admin/stats');

export const getAdminOrganizations = () =>
  requestClient.get<AdminOrganization[]>('/v1/admin/organizations');

export const updateOrganizationStatus = (id: string, status: string) =>
  requestClient.request(`/v1/admin/organizations/${id}/status`, {
    data: { status },
    method: 'PATCH',
  });

export const getAdminUsers = () =>
  requestClient.get<AdminUser[]>('/v1/admin/users');

export const updateUserStatus = (id: string, status: string) =>
  requestClient.request(`/v1/admin/users/${id}/status`, {
    data: { status },
    method: 'PATCH',
  });

export const getAdminCoursewares = () =>
  requestClient.get<AdminCourseware[]>('/v1/admin/coursewares');

export const updateCoursewareStatus = (id: string, status: string) =>
  requestClient.request(`/v1/admin/coursewares/${id}/status`, {
    data: { status },
    method: 'PATCH',
  });

export const getAdminQuestions = (query = '') =>
  requestClient.get<{ items: AdminQuestion[]; total: number }>(
    `/v1/admin/question-bank/questions${query ? `?${query}` : ''}`,
  );

export const getAdminQuestionBankMeta = () =>
  requestClient.get<AdminQuestionBankMeta>('/v1/admin/question-bank/meta');

export const getAdminQuestionPackages = (query = '') =>
  requestClient.get<{
    items: AdminQuestionPackage[];
    total: number;
  }>(`/v1/admin/question-bank/packages${query ? `?${query}` : ''}`);

export const createAdminQuestionPackage = (data: Record<string, unknown>) =>
  requestClient.post<AdminQuestionPackage>(
    '/v1/admin/question-bank/packages',
    data,
  );

export const updateAdminQuestionPackage = (
  id: string,
  data: Record<string, unknown>,
) =>
  requestClient.request(`/v1/admin/question-bank/packages/${id}`, {
    data,
    method: 'PATCH',
  });

export const archiveAdminQuestionPackage = (id: string) =>
  requestClient.delete(`/v1/admin/question-bank/packages/${id}`);

export const getAdminWorkbook = (id: string) =>
  requestClient.get<AdminWorkbookDetail>(
    `/v1/admin/question-bank/workbooks/${id}`,
  );

export const createAdminWorkbook = (
  packageId: string,
  data: Record<string, unknown>,
) =>
  requestClient.post(
    `/v1/admin/question-bank/packages/${packageId}/workbooks`,
    data,
  );

export const updateAdminWorkbook = (
  id: string,
  data: Record<string, unknown>,
) =>
  requestClient.request(`/v1/admin/question-bank/workbooks/${id}`, {
    data,
    method: 'PATCH',
  });

export const archiveAdminWorkbook = (id: string) =>
  requestClient.delete(`/v1/admin/question-bank/workbooks/${id}`);

export const setAdminWorkbookQuestions = (
  workbookId: string,
  questionIds: string[],
) =>
  requestClient.put(
    `/v1/admin/question-bank/workbooks/${workbookId}/questions`,
    { questionIds },
  );

export const createAdminQuestion = (data: Record<string, unknown>) =>
  requestClient.post<AdminQuestion>(
    '/v1/admin/question-bank/questions',
    data,
  );

export const updateAdminQuestion = (
  id: string,
  data: Record<string, unknown>,
) =>
  requestClient.request(`/v1/admin/question-bank/questions/${id}`, {
    data,
    method: 'PATCH',
  });

export const archiveAdminQuestion = (id: string) =>
  requestClient.delete(`/v1/admin/question-bank/questions/${id}`);

export const getAdminQuestionCategories = (includeArchived = false) =>
  requestClient.get<AdminQuestionCategory[]>(
    `/v1/admin/question-bank/categories?includeArchived=${includeArchived ? '1' : '0'}`,
  );

export const createAdminQuestionCategory = (
  data: Record<string, unknown>,
) =>
  requestClient.post('/v1/admin/question-bank/categories', data);

export const updateAdminQuestionCategory = (
  id: string,
  data: Record<string, unknown>,
) =>
  requestClient.request(`/v1/admin/question-bank/categories/${id}`, {
    data,
    method: 'PATCH',
  });

export const archiveAdminQuestionCategory = (id: string) =>
  requestClient.delete(`/v1/admin/question-bank/categories/${id}`);

export const getAdminExams = () =>
  requestClient.get<AdminExam[]>('/v1/admin/exams');

export const getAdminAuditLogs = () =>
  requestClient.get<AdminAuditLog[]>('/v1/admin/audit-logs');

export const getSystemHealth = () =>
  requestClient.get<SystemHealth>('/v1/admin/system/health');
