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
