import type { AuthenticatedUser } from '../platform/platform.types';

export interface CoursewareQuery {
  competition?: string;
  favorite?: string;
  keyword?: string;
  page?: string;
  pageSize?: string;
  scope?: string;
  subject?: string;
  type?: string;
}

export type CurrentUser = AuthenticatedUser;
