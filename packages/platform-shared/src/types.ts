export type ContentStatus = 'ARCHIVED' | 'DRAFT' | 'PUBLISHED';
export type ProjectKind = 'cpp' | 'python' | 'scratch';

export interface QuestionRubricItem {
  id: string;
  label: string;
  points: number;
}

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

export type CoursewareType = 'EXAM_PAPER' | 'SYSTEM_LESSON';
export type CoursewareVisibility = 'ORG' | 'PLATFORM' | 'PRIVATE';
export type ResourceKind = 'AUDIO' | 'DOCUMENT' | 'IMAGE' | 'LINK' | 'VIDEO';
export type ResourceSource = 'LINK' | 'UPLOAD';

export interface CoursewareSlide {
  altText: string;
  id: string;
  order: number;
  url: string;
}

export interface CourseResource {
  externalUrl?: null | string;
  id: string;
  kind: ResourceKind;
  mimeType?: null | string;
  name: string;
  order: number;
  size?: null | number;
  source: ResourceSource;
  updatedAt: string;
  url?: null | string;
}

export interface Course {
  authorizedStudentCount: number;
  description: string;
  id: string;
  order: number;
  progress?: number;
  resources: CourseResource[];
  title: string;
  visibleToStudent: boolean;
}

export interface CoursewareSection {
  courses: Course[];
  id: string;
  order: number;
  title: string;
}

export interface Courseware {
  authorName?: string;
  canEdit: boolean;
  courseCount: number;
  courseType: CoursewareType;
  coverUrl?: null | string;
  createdAt?: string;
  description: string;
  examCategory: string;
  favorite: boolean;
  favoriteCount?: number;
  id: string;
  level: string;
  published: boolean;
  resourceCount: number;
  slides?: CoursewareSlide[];
  subject: string;
  tags: string[];
  title: string;
  updatedAt?: string;
  visibility: CoursewareVisibility;
  visibleToStudent?: boolean;
}

export interface CoursewareDetail extends Courseware {
  details: string;
  sections: CoursewareSection[];
}

export interface Question {
  answer?: unknown;
  canEdit?: boolean;
  content: string;
  difficulty?: string;
  editorKind?: '' | ProjectKind;
  explanation?: string;
  id: string;
  knowledgePoint: string;
  options: string[];
  packageUsage?: Array<{ id: string; subject: string; title: string }>;
  passRate?: null | number;
  points?: number;
  rubric?: QuestionRubricItem[];
  sortOrder?: number;
  status?: ContentStatus;
  title: string;
  type: 'FILL' | 'JUDGE' | 'MULTIPLE' | 'PROGRAMMING' | 'SINGLE';
}

export interface QuestionCategoryNode {
  children: QuestionCategoryNode[];
  createdAt: string;
  id: string;
  name: string;
  parentId?: null | string;
  path: string;
  sortOrder: number;
  status: ContentStatus;
  updatedAt: string;
}

export interface QuestionPackageCategory {
  id: string;
  name: string;
  path: string;
}

export interface PracticeWorkbook {
  canEdit?: boolean;
  description: string;
  id: string;
  packageId: string;
  questionCount: number;
  sortOrder: number;
  status: ContentStatus;
  title: string;
  updatedAt: string;
}

export interface QuestionPackage {
  authorId: string;
  canDelete?: boolean;
  canEdit?: boolean;
  categories: QuestionPackageCategory[];
  coverUrl?: null | string;
  createdAt: string;
  description: string;
  examCategory: string;
  id: string;
  levels: string[];
  publishedAt?: null | string;
  questionCount: number;
  status: ContentStatus;
  subject: string;
  tenantId: string;
  title: string;
  updatedAt: string;
  workbookCount: number;
  workbooks: PracticeWorkbook[];
  year: number;
}

export interface PracticeAttempt {
  allowExplanation?: boolean;
  completedAt?: null | string;
  id: string;
  objectiveCorrect?: number;
  objectiveCount?: number;
  questions?: Question[];
  score?: null | number;
  startedAt: string;
  status: 'COMPLETED' | 'IN_PROGRESS';
  workbookId: string;
}

export interface PracticeAnswer {
  answer: unknown;
  completedAt: string;
  correct: boolean | null;
  explanation?: string;
  pointsEarned: null | number;
  questionId: string;
  submissionId?: null | string;
}

export interface PracticeAttemptDetail extends PracticeAttempt {
  answers: PracticeAnswer[];
  packageTitle?: string;
  workbookTitle?: string;
}

export interface PracticeWorkbookDetail extends PracticeWorkbook {
  activeAttempt?: null | PracticeAttempt;
  allowExplanation?: boolean;
  categoryIds?: string[];
  examCategory?: string;
  history?: PracticeAttempt[];
  items: Question[];
  levels?: string[];
  packageTitle?: string;
  subject?: string;
  year?: number;
}

export interface QuestionPackageGrant {
  allowExplanation: boolean;
  expiresAt?: null | string;
  id: string;
  packageId: string;
  packageTitle: string;
  status: string;
  targetId: string;
  targetName?: string;
  targetType: 'CLASS' | 'STUDENT';
}

export interface QuestionBankMeta {
  categories: QuestionCategoryNode[];
  examCategories: string[];
  levels: string[];
  subjects: string[];
  years: number[];
}

export interface Exam {
  allowAnswerRelease: boolean;
  attempts: number;
  closeAt?: null | string;
  durationMinutes: number;
  id: string;
  kind: string;
  mode: 'MOCK' | 'TIMED';
  openAt?: null | string;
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

export interface Project {
  content: Record<string, unknown>;
  id: string;
  kind: ProjectKind;
  name: string;
  revision: number;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  canDelete?: boolean;
  canEdit?: boolean;
  examTitle?: string;
  ownerName?: string;
  submissionId?: string;
}

export interface TeacherStudent {
  classes: Array<{ id: string; name: string }>;
  email?: string;
  id: string;
  joinedAt: string;
  name: string;
  phone: string;
  status: string;
}

export interface StudentInvitation {
  classId?: null | string;
  className?: null | string;
  code: string;
  createdAt: string;
  expiresAt: string;
  id: string;
  maxUses: number;
  status: string;
  targetPhone?: null | string;
  usedCount: number;
}

export interface TrainingEvent {
  description: string;
  endAt: string;
  enrolled: boolean;
  enrollmentStatus?: null | string;
  id: string;
  kind: 'RESEARCH_ACTIVITY' | 'TEACHER_TRAINING';
  location: string;
  materials: Array<{ label: string; url: string }>;
  progress: number;
  speaker: string;
  startAt: string;
  status: string;
  summary: string;
  title: string;
}

export interface GradingSubmission {
  autoScore: null | number;
  content: Record<string, unknown>;
  createdAt: string;
  id: string;
  manualComment: string;
  manualScore: null | number;
  maxScore: number;
  project?: null | ProjectSummary;
  questionSnapshot: Question | Record<string, unknown>;
  questionTitle?: string;
  rubrics: QuestionRubricItem[];
  status: string;
  studentName: string;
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
