import type { MembershipRole } from '../platform/platform.types';

export interface SessionMembership {
  organizationId: string;
  organizationName: string;
  role: MembershipRole;
}

export interface SessionUser {
  id: string;
  memberships: SessionMembership[];
  name: string;
  phone: string;
  platformRole: 'ADMIN' | 'USER';
}
