export type PortalRole =
  | 'ORG_ADMIN'
  | 'ORG_OWNER'
  | 'STUDENT'
  | 'SUPER_ADMIN'
  | 'TEACHER';

export interface Membership {
  organizationId: string;
  organizationName: string;
  role: PortalRole;
}

export interface SessionUser {
  id: string;
  memberships: Membership[];
  name: string;
  phone: string;
  platformRole: 'ADMIN' | 'USER';
}

export interface LoginResult {
  accessToken: string;
  user: SessionUser;
}

export interface Course {
  authorName?: string;
  description: string;
  id: string;
  lessonCount: number;
  published: boolean;
  subject: string;
  title: string;
  visibility: 'ORG' | 'PLATFORM' | 'PRIVATE';
}

export interface CourseLesson {
  content: string;
  id: string;
  order: number;
  resourceType: string;
  resourceUrl?: null | string;
  title: string;
}

export interface Question {
  answer?: unknown;
  content: string;
  explanation?: string;
  id: string;
  options: string[];
  subject: string;
  title: string;
  type: 'FILL' | 'JUDGE' | 'MULTIPLE' | 'PROGRAMMING' | 'SINGLE';
}

export interface Exam {
  allowAnswerRelease: boolean;
  attempts: number;
  durationMinutes: number;
  id: string;
  kind: string;
  mode: 'MOCK' | 'TIMED';
  openAt?: null | string;
  closeAt?: null | string;
  published: boolean;
  questionCount: number;
  title: string;
}

export interface ExamAttempt {
  answers: Record<string, unknown>;
  examId: string;
  expiresAt?: null | string;
  id: string;
  score?: null | number;
  startedAt: string;
  status: string;
  submittedAt?: null | string;
}

export type ProjectKind = 'cpp' | 'python' | 'scratch';

export interface Project {
  content: Record<string, unknown>;
  id: string;
  kind: ProjectKind;
  name: string;
  revision: number;
  updatedAt: string;
}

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

export interface AuditLog {
  action: string;
  actorName?: null | string;
  createdAt: string;
  id: string;
  targetId: string;
  targetType: string;
}
