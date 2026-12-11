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

export interface AdminCourse {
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
  id: string;
  organizationName?: string;
  subject: string;
  title: string;
  type: string;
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

export const getAdminCourses = () =>
  requestClient.get<AdminCourse[]>('/v1/admin/courses');

export const updateCourseStatus = (id: string, status: string) =>
  requestClient.request(`/v1/admin/courses/${id}/status`, {
    data: { status },
    method: 'PATCH',
  });

export const getAdminQuestions = () =>
  requestClient.get<AdminQuestion[]>('/v1/admin/questions');

export const getAdminExams = () =>
  requestClient.get<AdminExam[]>('/v1/admin/exams');

export const getAdminAuditLogs = () =>
  requestClient.get<AdminAuditLog[]>('/v1/admin/audit-logs');

export const getSystemHealth = () =>
  requestClient.get<SystemHealth>('/v1/admin/system/health');
