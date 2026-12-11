export type MembershipRole =
  | 'ORG_ADMIN'
  | 'ORG_OWNER'
  | 'STUDENT'
  | 'TEACHER';

export interface AuthenticatedUser {
  id: string;
  memberships: Array<{
    organizationId: string;
    organizationName: string;
    role: MembershipRole;
  }>;
  name: string;
  phone: string;
  platformRole: 'ADMIN' | 'USER';
}
