import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service';

function createService() {
  return new AuthService(
    {} as never,
    {
      signAsync: vi.fn(),
    } as never,
  );
}

function createLoginService(phone = '13800000999') {
  const prisma = {
    membership: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    organization: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'user-1',
        name: '测试用户',
        phone,
        platformRole: 'USER',
        status: 'ACTIVE',
      }),
    },
  };
  const jwt = {
    signAsync: vi.fn().mockResolvedValue('signed-token'),
  };

  return new AuthService(prisma as never, jwt as never);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('AuthService SMS delivery', () => {
  it('returns a development code and does not call an SMS gateway in demo mode', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('DEV_AUTH', 'true');

    const result = await createService().requestCode('13800000000');

    expect(result).toMatchObject({
      devCode: '123456',
      expiresIn: 300,
      sent: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires an SMS webhook in production', async () => {
    vi.stubEnv('DEV_AUTH', 'false');
    vi.stubEnv('SMS_WEBHOOK_URL', '');

    await expect(createService().requestCode('13800000001')).rejects.toThrow(
      '短信服务未配置',
    );
  });

  it('sends a random code through the configured webhook', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('DEV_AUTH', 'false');
    vi.stubEnv('SMS_WEBHOOK_URL', 'https://sms.example.test/send');
    vi.stubEnv('SMS_WEBHOOK_TOKEN', 'gateway-token');

    const result = await createService().requestCode('13800000002');

    expect(result).toEqual({ expiresIn: 300, sent: true });
    expect(result).not.toHaveProperty('devCode');
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      RequestInit & { headers: Record<string, string> },
    ];
    const payload = JSON.parse(String(init.body)) as {
      code: string;
      expiresInSeconds: number;
      phone: string;
      purpose: string;
    };
    expect(url).toBe('https://sms.example.test/send');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer gateway-token');
    expect(payload).toMatchObject({
      expiresInSeconds: 300,
      phone: '13800000002',
      purpose: 'login',
    });
    expect(payload.code).toMatch(/^\d{6}$/);
  });

  it('invalidates the code when the SMS webhook fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 502 })),
    );
    vi.stubEnv('DEV_AUTH', 'false');
    vi.stubEnv('SMS_WEBHOOK_URL', 'https://sms.example.test/send');

    await expect(createService().requestCode('13800000003')).rejects.toThrow(
      '验证码发送失败',
    );
  });

  it('throttles production resend requests for the same phone', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('DEV_AUTH', 'false');
    vi.stubEnv('SMS_WEBHOOK_URL', 'https://sms.example.test/send');

    const service = createService();
    await service.requestCode('13800000004');
    await expect(service.requestCode('13800000004')).rejects.toMatchObject({
      status: 429,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe('AuthService passwordless demo accounts', () => {
  it.each(['13800000001', '13800000002'])(
    'allows %s to log in without a verification code in production',
    async (phone) => {
      vi.stubEnv('DEV_AUTH', 'false');

      await expect(
        createLoginService(phone).login(phone),
      ).resolves.toMatchObject({
        accessToken: 'signed-token',
        user: { memberships: [], phone },
      });
    },
  );

  it('still requires an OTP for other accounts in production', async () => {
    vi.stubEnv('DEV_AUTH', 'false');

    await expect(createLoginService().login('13800000999')).rejects.toThrow(
      '验证码错误或已过期',
    );
  });

  it('creates the preset teacher account with a teacher membership', async () => {
    vi.stubEnv('DEV_AUTH', 'false');
    const createdUser = {
      id: 'teacher-1',
      name: '教师0001',
      phone: '13800000001',
      platformRole: 'USER',
      status: 'ACTIVE',
    };
    const membershipCreate = vi.fn().mockResolvedValue({});
    const prisma = {
      membership: {
        create: membershipCreate,
        findMany: vi.fn().mockResolvedValue([]),
      },
      organization: {
        findFirst: vi.fn().mockResolvedValue({ id: 'org-1' }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      user: {
        create: vi.fn().mockResolvedValue(createdUser),
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValue(createdUser),
      },
    };
    const service = new AuthService(
      prisma as never,
      { signAsync: vi.fn().mockResolvedValue('signed-token') } as never,
    );

    await expect(service.login('13800000001')).resolves.toMatchObject({
      accessToken: 'signed-token',
    });
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { name: '教师0001', phone: '13800000001' },
    });
    expect(membershipCreate).toHaveBeenCalledWith({
      data: {
        role: 'TEACHER',
        tenantId: 'org-1',
        userId: 'teacher-1',
      },
    });
  });

  it('does not bypass OTP when registering a teacher', async () => {
    vi.stubEnv('DEV_AUTH', 'false');

    await expect(
      createLoginService('13800000001').registerTeacher({
        code: '',
        name: '教师',
        organizationName: '测试机构',
        phone: '13800000001',
      }),
    ).rejects.toThrow('验证码错误或已过期');
  });
});
