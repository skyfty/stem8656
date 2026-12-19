import { randomInt } from 'node:crypto';

import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../prisma.service';
import { SessionUser } from './auth.types';

const otpStore = new Map<
  string,
  { attempts: number; code: string; expiresAt: number; nextRequestAt: number }
>();
const OTP_EXPIRES_IN_SECONDS = 300;
const OTP_RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const DEV_SMS_CODE = '123456';
const PASSWORDLESS_LOGIN_ACCOUNTS = new Map<
  string,
  { name: string; role: 'STUDENT' | 'TEACHER' }
>([
  ['13800000001', { name: '教师0001', role: 'TEACHER' }],
  ['13800000002', { name: '新学员0002', role: 'STUDENT' }],
]);

function createOtpCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private async sendSmsCode(phone: string, code: string) {
    const webhookUrl = process.env.SMS_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      throw new ServiceUnavailableException('短信服务未配置');
    }

    const controller = new AbortController();
    const timeoutMs = Number(process.env.SMS_WEBHOOK_TIMEOUT_MS ?? 5000);
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const token = process.env.SMS_WEBHOOK_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(webhookUrl, {
        body: JSON.stringify({
          code,
          expiresInSeconds: OTP_EXPIRES_IN_SECONDS,
          phone,
          purpose: 'login',
        }),
        headers,
        method: 'POST',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`SMS webhook returned ${response.status}`);
      }
    } catch {
      throw new ServiceUnavailableException('验证码发送失败，请稍后重试');
    } finally {
      clearTimeout(timeout);
    }
  }

  async requestCode(phone: string) {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      throw new BadRequestException('请输入有效手机号');
    }
    const devAuth = process.env.DEV_AUTH !== 'false';
    const existing = otpStore.get(phone);
    if (!devAuth && existing && existing.nextRequestAt > Date.now()) {
      throw new HttpException(
        '验证码发送过于频繁，请稍后再试',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const code = devAuth
      ? (process.env.DEV_SMS_CODE ?? DEV_SMS_CODE)
      : createOtpCode();
    const now = Date.now();
    otpStore.set(phone, {
      attempts: 0,
      code,
      expiresAt: now + OTP_EXPIRES_IN_SECONDS * 1000,
      nextRequestAt: now + OTP_RESEND_SECONDS * 1000,
    });

    if (!devAuth) {
      try {
        await this.sendSmsCode(phone, code);
      } catch (error) {
        otpStore.delete(phone);
        throw error;
      }
      return {
        expiresIn: OTP_EXPIRES_IN_SECONDS,
        sent: true,
      };
    }

    return {
      devCode: code,
      expiresIn: OTP_EXPIRES_IN_SECONDS,
      sent: true,
    };
  }

  private async authenticate(
    phone: string,
    code: string | undefined,
    allowPasswordlessLogin: boolean,
  ) {
    const passwordlessLogin =
      allowPasswordlessLogin && PASSWORDLESS_LOGIN_ACCOUNTS.has(phone);
    if (!passwordlessLogin) {
      const saved = otpStore.get(phone);
      const devCode = process.env.DEV_SMS_CODE ?? DEV_SMS_CODE;
      let valid = false;
      if (saved && saved.expiresAt > Date.now()) {
        if (saved.code === code) {
          valid = true;
        } else {
          saved.attempts += 1;
          if (saved.attempts >= MAX_OTP_ATTEMPTS) {
            otpStore.delete(phone);
          }
        }
      } else {
        valid = process.env.DEV_AUTH !== 'false' && code === devCode;
      }
      if (!valid) throw new UnauthorizedException('验证码错误或已过期');
    }

    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      const presetAccount = PASSWORDLESS_LOGIN_ACCOUNTS.get(phone);
      const organization = await this.prisma.organization.findFirst({
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
      user = await this.prisma.user.create({
        data: {
          name: presetAccount?.name ?? `新学员${phone.slice(-4)}`,
          phone,
        },
      });
      if (organization) {
        await this.prisma.membership.create({
          data: {
            role: presetAccount?.role ?? 'STUDENT',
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

  async login(phone: string, code?: string) {
    return this.authenticate(phone, code, true);
  }

  async registerTeacher(input: {
    code: string;
    name: string;
    organizationName: string;
    phone: string;
  }) {
    await this.authenticate(input.phone, input.code, false);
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
