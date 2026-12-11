import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../prisma.service';
import { SessionUser } from './auth.types';

const otpStore = new Map<string, { code: string; expiresAt: number }>();

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  requestCode(phone: string) {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      throw new BadRequestException('请输入有效手机号');
    }
    const code = process.env.DEV_SMS_CODE ?? '123456';
    otpStore.set(phone, {
      code,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    return {
      devCode: process.env.DEV_AUTH === 'false' ? undefined : code,
      expiresIn: 300,
      sent: true,
    };
  }

  async login(phone: string, code: string) {
    const saved = otpStore.get(phone);
    const devCode = process.env.DEV_SMS_CODE ?? '123456';
    const valid =
      saved && saved.expiresAt > Date.now()
        ? saved.code === code
        : process.env.DEV_AUTH !== 'false' && code === devCode;
    if (!valid) throw new UnauthorizedException('验证码错误或已过期');

    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      const organization = await this.prisma.organization.findFirst({
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
      user = await this.prisma.user.create({
        data: {
          name: `新学员${phone.slice(-4)}`,
          phone,
        },
      });
      if (organization) {
        await this.prisma.membership.create({
          data: {
            role: 'STUDENT',
            tenantId: organization.id,
            userId: user.id,
          },
        });
      }
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('账号已被停用');
    }
    otpStore.delete(phone);
    const accessToken = await this.jwt.signAsync({ sub: user.id });
    return {
      accessToken,
      user: await this.getSession(user.id),
    };
  }

  async registerTeacher(input: {
    code: string;
    name: string;
    organizationName: string;
    phone: string;
  }) {
    await this.login(input.phone, input.code);
    let user = await this.prisma.user.findUnique({
      where: { phone: input.phone },
    });
    if (!user) throw new UnauthorizedException('验证码登录失败');
    user = await this.prisma.user.update({
      where: { id: user.id },
      data: { name: input.name },
    });
    const slug = `${input.phone.slice(-4)}-${Date.now().toString(36)}`;
    const organization = await this.prisma.organization.create({
      data: {
        name: input.organizationName,
        slug,
      },
    });
    await this.prisma.membership.create({
      data: {
        role: 'ORG_OWNER',
        tenantId: organization.id,
        userId: user.id,
      },
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id }),
      user: await this.getSession(user.id),
    };
  }

  async getSession(userId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('用户不存在');
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE' },
    });
    const organizations = await this.prisma.organization.findMany({
      where: { id: { in: memberships.map((item) => item.tenantId) } },
    });
    const orgMap = new Map(organizations.map((org) => [org.id, org]));
    return {
      id: user.id,
      memberships: memberships
        .filter((item) => orgMap.get(item.tenantId)?.status === 'ACTIVE')
        .map((item) => ({
          organizationId: item.tenantId,
          organizationName: orgMap.get(item.tenantId)?.name ?? '未知机构',
          role: item.role as SessionUser['memberships'][number]['role'],
        })),
      name: user.name,
      phone: user.phone,
      platformRole: user.platformRole as 'ADMIN' | 'USER',
    };
  }

  async getUserInfo(userId: string) {
    const session = await this.getSession(userId);
    return {
      avatar: '',
      homePath: session.platformRole === 'ADMIN' ? '/analytics' : '/home',
      realName: session.name,
      roles: session.platformRole === 'ADMIN' ? ['super'] : ['user'],
      userId: session.id,
      username: session.name,
    };
  }

  getCodes(user: SessionUser) {
    if (user.platformRole === 'ADMIN') {
      return [
        'audit:read',
        'content:audit',
        'pii:read',
        'system:operate',
        'tenant:manage',
        'user:manage',
      ];
    }
    return user.memberships.map((item) => `${item.role.toLowerCase()}:read`);
  }
}
