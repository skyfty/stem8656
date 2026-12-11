import { useState } from 'react';

import { post, setAccessToken } from './api';
import { useAuth } from './auth';
import { appPath } from './paths';
import { BrandMark, brandName, ThemeToggle } from './theme';

export function LoginPage({ portal }: { portal: 'student' | 'teacher' }) {
  const { login } = useAuth();
  const [phone, setPhone] = useState(
    portal === 'teacher' ? '13800000001' : '13800000002',
  );
  const [code, setCode] = useState('123456');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');

  async function requestCode() {
    try {
      const result = await post<{ devCode?: string }>('/auth/sms/request', {
        phone,
      });
      setMessage(
        result.devCode
          ? `演示验证码：${result.devCode}`
          : '验证码已发送，请查看手机短信。',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '验证码发送失败');
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      if (registerMode && portal === 'teacher') {
        const result = await post<{ accessToken: string }>('/auth/register-teacher', {
          code,
          name,
          organizationName,
          phone,
        });
        setAccessToken(result.accessToken);
      } else {
        await login(phone, code);
      }
      location.assign(appPath('/home'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '登录失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`portal-login-shell ${
        portal === 'student' ? 'login-student' : 'login-teacher'
      }`}
    >
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <form
        className="portal-login-card"
        onSubmit={submit}
      >
        <div className="mb-8">
          <div className="mb-4 flex items-center gap-3">
            <BrandMark size={44} />
            <div>
              <div className="text-sm font-semibold">{brandName}</div>
              <div className="text-xs text-slate-500">
                {portal === 'teacher' ? '教师工作台' : '学员学习中心'}
              </div>
            </div>
          </div>
          <h1 className="text-2xl font-semibold">
            {portal === 'teacher' ? '教师登录' : '学员登录'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            使用手机号和验证码进入
            {portal === 'teacher' ? '教师工作台' : '学习中心'}。
          </p>
        </div>

        <div className="demo-login-card">
          <span className="demo-login-icon">
            {portal === 'teacher' ? '教' : '星'}
          </span>
          <span>
            <strong>
              {portal === 'teacher' ? '教师演示账号' : '学生演示账号'}
            </strong>
            <small>
              {portal === 'teacher'
                ? '已预置课件、题库、学生和培训数据'
                : '已加入班级，可体验课程、考试和作品'}
            </small>
          </span>
          <em>已预填</em>
        </div>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-sm font-medium">手机号</span>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500"
            onChange={(event) => setPhone(event.target.value)}
            value={phone}
          />
        </label>
        {registerMode && portal === 'teacher' && (
          <>
            <label className="mb-4 block">
              <span className="mb-1.5 block text-sm font-medium">教师姓名</span>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            </label>
            <label className="mb-4 block">
              <span className="mb-1.5 block text-sm font-medium">机构名称</span>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                onChange={(event) => setOrganizationName(event.target.value)}
                placeholder="创建自己的教学机构"
                value={organizationName}
              />
            </label>
          </>
        )}
        <label className="mb-4 block">
          <span className="mb-1.5 block text-sm font-medium">验证码</span>
          <div className="flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500"
              onChange={(event) => setCode(event.target.value)}
              value={code}
            />
            <button
              className="shrink-0 rounded-lg border border-slate-300 px-3 text-sm hover:bg-slate-50"
              onClick={requestCode}
              type="button"
            >
              获取验证码
            </button>
          </div>
        </label>
        {message && (
          <div className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-700">
            {message}
          </div>
        )}
        <button
          className="w-full rounded-lg bg-blue-600 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          disabled={
            loading ||
            (registerMode &&
              portal === 'teacher' &&
              (!name.trim() || !organizationName.trim()))
          }
          type="submit"
        >
          {loading ? '处理中…' : registerMode ? '创建教师账号' : '登录'}
        </button>
        {portal === 'teacher' && (
          <button
            className="mt-3 w-full text-sm text-blue-600"
            onClick={() => setRegisterMode((value) => !value)}
            type="button"
          >
            {registerMode ? '返回登录' : '首次使用？创建教师账号'}
          </button>
        )}
        <p className="mt-4 text-center text-xs text-slate-400">
          演示账号：教师 13800000001 / 学员 13800000002，验证码 123456。学员首次登录会自动注册。
        </p>
      </form>
    </div>
  );
}
