import type {
  LoginResult,
  Membership,
  PortalRole,
} from '@stem86/platform-shared';
import type { LucideIcon } from 'lucide-react';

import {
  BrandMark,
  brandName,
  isPasswordlessLoginPhone,
  post,
  setAccessToken,
  ThemeToggle,
} from '@stem86/platform-shared';
import {
  ArrowRight,
  Blocks,
  Braces,
  CheckCircle2,
  Code2,
  GraduationCap,
  LogIn,
  Presentation,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type LoginRole = 'student' | 'teacher';

interface RoleOption {
  description: string;
  icon: LucideIcon;
  id: LoginRole;
  label: string;
  path: string;
}

const roleOptions: RoleOption[] = [
  {
    description: '学习课程、完成练习与考试',
    icon: GraduationCap,
    id: 'student',
    label: '学员',
    path: '/student/',
  },
  {
    description: '管理班级、课程与教学任务',
    icon: Presentation,
    id: 'teacher',
    label: '教师',
    path: '/teacher/',
  },
];

const roleMap = new Map(roleOptions.map((role) => [role.id, role]));
const teacherRoles = new Set<PortalRole>(['ORG_ADMIN', 'ORG_OWNER', 'TEACHER']);
const defaultPhones: Record<LoginRole, string> = {
  student: '13800000002',
  teacher: '13800000001',
};

const moduleCards: Array<{
  action: 'login' | 'link';
  description: string;
  href?: string;
  icon: LucideIcon;
  label: string;
  role?: LoginRole;
}> = [
  {
    action: 'login',
    description: '课程编排、班级管理、题库组卷与作业评分。',
    icon: Presentation,
    label: '教师工作台',
    role: 'teacher',
  },
  {
    action: 'login',
    description: '课程学习、在线练习、考试答题与进度查看。',
    icon: GraduationCap,
    label: '学员学习中心',
    role: 'student',
  },
  {
    action: 'link',
    description: '用积木创作动画、游戏和互动作品。',
    href: '/scratch/',
    icon: Blocks,
    label: 'Scratch 积木编程',
  },
  {
    action: 'link',
    description: '积木与代码双模式，边搭建边学习 Python。',
    href: '/python/',
    icon: Braces,
    label: 'Python 编程环境',
  },
  {
    action: 'link',
    description: '在浏览器中编写、编译和运行 C++ 程序。',
    href: '/cpp/',
    icon: Code2,
    label: 'C++ 代码环境',
  },
];

function initialLoginRole() {
  const value = new URLSearchParams(window.location.search).get('login');
  return value === 'teacher' ? value : 'student';
}

function canAccessRole(role: LoginRole, result: LoginResult) {
  if (role === 'student') {
    return result.user.memberships.some(
      (membership: Membership) => membership.role === 'STUDENT',
    );
  }
  return result.user.memberships.some((membership: Membership) =>
    teacherRoles.has(membership.role),
  );
}

function clearLoginQuery() {
  const url = new URL(window.location.href);
  url.searchParams.delete('login');
  window.history.replaceState(window.history.state, '', url);
}

function workspaceUrl(role: LoginRole, accessToken: string) {
  if (!import.meta.env.DEV) {
    return roleMap.get(role)!.path;
  }
  const port = role === 'teacher' ? 5173 : 5174;
  return `http://${window.location.hostname}:${port}/#auth=${encodeURIComponent(accessToken)}`;
}

function LoginDialog({
  initialRole,
  onClose,
  open,
}: {
  initialRole: LoginRole;
  onClose: () => void;
  open: boolean;
}) {
  const phoneInput = useRef<HTMLInputElement>(null);
  const [activeRole, setActiveRole] = useState<LoginRole>(initialRole);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');

  useEffect(() => {
    if (open) {
      setActiveRole(initialRole);
      setPhone(defaultPhones[initialRole]);
      setRegisterMode(false);
      setError('');
      window.setTimeout(() => phoneInput.current?.focus(), 50);
    }
  }, [initialRole, open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(
      () => setCountdown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [countdown]);

  if (!open) return null;

  const selectedRole = roleMap.get(activeRole)!;

  function selectRole(role: LoginRole) {
    setActiveRole(role);
    setPhone(defaultPhones[role]);
    setRegisterMode(false);
    setError('');
    setNotice('');
  }

  async function requestCode() {
    setError('');
    setNotice('');
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError('请输入有效的 11 位手机号');
      return;
    }
    setLoading(true);
    try {
      const result = await post<{ devCode?: string; expiresIn: number }>(
        '/auth/sms/request',
        { phone },
      );
      setCountdown(60);
      setNotice(
        result.devCode
          ? `演示环境验证码为 ${result.devCode}，已自动填入。`
          : '验证码已发送，请查看手机短信。',
      );
      if (result.devCode) setCode(result.devCode);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '验证码获取失败');
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError('请输入有效的 11 位手机号');
      return;
    }
    const requiresCode = registerMode || !isPasswordlessLoginPhone(phone);
    if (requiresCode && !/^\d{6}$/.test(code)) {
      setError('请输入 6 位验证码');
      return;
    }
    if (registerMode && (!name.trim() || !organizationName.trim())) {
      setError('请填写教师姓名和机构名称');
      return;
    }

    setLoading(true);
    try {
      const result =
        activeRole === 'teacher' && registerMode
          ? await post<LoginResult>('/auth/register-teacher', {
              code,
              name: name.trim(),
              organizationName: organizationName.trim(),
              phone,
            })
          : await post<LoginResult>(
              '/auth/sms/login',
              requiresCode ? { code, phone } : { phone },
            );

      if (!canAccessRole(activeRole, result)) {
        setError(
          `当前账号没有${selectedRole.label}权限，请选择其他角色或使用对应账号登录。`,
        );
        return;
      }

      setAccessToken(result.accessToken);
      setNotice(`登录成功，正在进入${selectedRole.label}空间…`);
      window.location.replace(workspaceUrl(activeRole, result.accessToken));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '登录失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="login-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        aria-labelledby="login-title"
        aria-modal="true"
        className="login-dialog"
        role="dialog"
      >
        <button
          aria-label="关闭登录窗口"
          className="dialog-close"
          onClick={onClose}
          type="button"
        >
          <X size={18} />
        </button>

        <div className="dialog-heading">
          <div className="dialog-icon">
            <LogIn size={22} />
          </div>
          <div>
            <h2 id="login-title">登录平台</h2>
            <p>选择教师或学员身份，登录后将直接进入对应工作空间。</p>
          </div>
        </div>

        <div aria-label="登录角色" className="role-tabs" role="tablist">
          {roleOptions.map((role) => {
            const Icon = role.icon;
            const selected = activeRole === role.id;
            return (
              <button
                aria-selected={selected}
                className={selected ? 'role-tab active' : 'role-tab'}
                key={role.id}
                onClick={() => selectRole(role.id)}
                role="tab"
                type="button"
              >
                <Icon size={17} />
                <span>{role.label}</span>
              </button>
            );
          })}
        </div>

        <div className="role-summary">
          <selectedRole.icon size={20} />
          <div>
            <strong>{selectedRole.label}登录</strong>
            <span>{selectedRole.description}</span>
          </div>
        </div>

        <form className="login-form" onSubmit={submit}>
          {registerMode && activeRole === 'teacher' && (
            <>
              <label>
                <span>教师姓名</span>
                <input
                  autoComplete="name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="请输入姓名"
                  value={name}
                />
              </label>
              <label>
                <span>机构名称</span>
                <input
                  onChange={(event) => setOrganizationName(event.target.value)}
                  placeholder="例如：星光编程学校"
                  value={organizationName}
                />
              </label>
            </>
          )}

          <label>
            <span>手机号</span>
            <input
              autoComplete="tel"
              inputMode="numeric"
              maxLength={11}
              onChange={(event) =>
                setPhone(event.target.value.replace(/\D/g, ''))
              }
              placeholder="请输入手机号"
              ref={phoneInput}
              value={phone}
            />
          </label>

          {(registerMode || !isPasswordlessLoginPhone(phone)) && (
            <label>
              <span>验证码</span>
              <div className="code-field">
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, ''))
                  }
                  value={code}
                />
                <button
                  disabled={countdown > 0 || loading}
                  onClick={requestCode}
                  type="button"
                >
                  {countdown > 0 ? `${countdown} 秒` : '获取验证码'}
                </button>
              </div>
            </label>
          )}

          {error && (
            <div className="form-message error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="form-message notice" role="status">
              <CheckCircle2 size={16} />
              {notice}
            </div>
          )}

          <div
            className={`login-actions ${
              activeRole === 'teacher' ? 'with-register' : ''
            }`}
          >
            <button className="submit-login" disabled={loading} type="submit">
              {loading
                ? '正在处理…'
                : registerMode
                  ? '创建并登录'
                  : `登录${selectedRole.label}空间`}
              {!loading && <ArrowRight size={17} />}
            </button>

            {activeRole === 'teacher' && (
              <button
                className="register-toggle compact"
                onClick={() => {
                  setRegisterMode((value) => !value);
                  setError('');
                  setNotice('');
                }}
                type="button"
              >
                {registerMode ? '返回登录' : '注册'}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

export function App() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRole, setLoginRole] = useState<LoginRole>(initialLoginRole);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('login')) {
      setLoginOpen(true);
    }
  }, []);

  function openLogin(role: LoginRole = 'student') {
    setLoginRole(role);
    setLoginOpen(true);
  }

  function closeLogin() {
    setLoginOpen(false);
    clearLoginQuery();
  }

  return (
    <div className="home-shell">
      <header className="site-header">
        <a className="brand-link" href="/">
          <BrandMark size={38} />
          <span>
            <strong>{brandName}</strong>
            <small>STEM Learning Platform</small>
          </span>
        </a>
        <nav aria-label="主导航">
          <a href="#platform">平台能力</a>
          <a href="#workspaces">工作空间</a>
          <ThemeToggle />
          <button className="nav-login" onClick={() => openLogin()} type="button">
            登录平台
          </button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <Sparkles size={16} />
              让创意成为可运行的作品
            </div>
            <h1>
              一站式编程教学
              <span>从课堂走向创造</span>
            </h1>
            <p>
              为教师、学员与机构提供课程管理、在线考试、学习进度和三类编程环境，
              让每一次学习都有清晰的起点与可见的成果。
            </p>
            <div className="hero-actions">
              <button
                className="primary-action"
                onClick={() => openLogin()}
                type="button"
              >
                开始使用
                <ArrowRight size={18} />
              </button>
              <a className="secondary-action" href="#platform">
                了解平台能力
              </a>
            </div>
            <div className="hero-proof">
              <span>
                <CheckCircle2 size={16} /> 多角色统一入口
              </span>
              <span>
                <CheckCircle2 size={16} /> 三种编程环境
              </span>
              <span>
                <CheckCircle2 size={16} /> 浏览器直接使用
              </span>
            </div>
          </div>

          <div aria-hidden="true" className="hero-visual">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="visual-card visual-teacher">
              <span className="visual-icon blue">
                <Presentation size={22} />
              </span>
              <div>
                <strong>教师工作台</strong>
                <small>课程、班级、考试</small>
              </div>
              <span className="status-dot" />
            </div>
            <div className="visual-card visual-student">
              <span className="visual-icon green">
                <GraduationCap size={22} />
              </span>
              <div>
                <strong>学习进度</strong>
                <small>已完成 8 / 12 课</small>
              </div>
              <div className="progress-ring">67%</div>
            </div>
            <div className="visual-card visual-code">
              <span className="visual-icon violet">
                <Code2 size={22} />
              </span>
              <div className="code-lines">
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="visual-card visual-people">
              <span className="visual-icon orange">
                <UsersRound size={22} />
              </span>
              <div>
                <strong>活力课堂</strong>
                <small>教师与学员实时协作</small>
              </div>
            </div>
            <div className="hero-core">
              <BrandMark size={72} />
            </div>
          </div>
        </section>

        <section className="feature-strip" id="platform">
          <div>
            <span>01</span>
            <strong>统一教学管理</strong>
            <p>课程、班级、题库和考试在一个平台内协同。</p>
          </div>
          <div>
            <span>02</span>
            <strong>多语言编程环境</strong>
            <p>从 Scratch 积木到 Python 与 C++，循序渐进。</p>
          </div>
          <div>
            <span>03</span>
            <strong>数据驱动学习</strong>
            <p>学习进度、考试成绩和作品成果清晰可见。</p>
          </div>
        </section>

        <section className="workspaces" id="workspaces">
          <div className="section-heading">
            <div>
              <span className="section-kicker">WORKSPACES</span>
              <h2>选择你的工作空间</h2>
            </div>
            <p>
              教师和学员共用一次登录体验，进入后分别获得专属功能与权限。
            </p>
          </div>

          <div className="module-grid">
            {moduleCards.map((card, index) => {
              const Icon = card.icon;
              const className = `module-card module-${index + 1}`;
              if (card.action === 'link') {
                return (
                  <a className={className} href={card.href} key={card.label}>
                    <span className="module-icon">
                      <Icon size={25} />
                    </span>
                    <div>
                      <h3>{card.label}</h3>
                      <p>{card.description}</p>
                    </div>
                    <span className="module-arrow">
                      直接打开 <ArrowRight size={16} />
                    </span>
                  </a>
                );
              }
              return (
                <button
                  className={className}
                  key={card.label}
                  onClick={() => openLogin(card.role)}
                  type="button"
                >
                  <span className="module-icon">
                    <Icon size={25} />
                  </span>
                  <div>
                    <h3>{card.label}</h3>
                    <p>{card.description}</p>
                  </div>
                  <span className="module-arrow">
                    登录进入 <ArrowRight size={16} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="closing-cta">
          <div>
            <span className="section-kicker">START CREATING</span>
            <h2>准备好开始今天的编程课了吗？</h2>
            <p>从统一入口登录，选择适合你的工作空间。</p>
          </div>
          <button className="primary-action" onClick={() => openLogin()} type="button">
            登录平台 <ArrowRight size={18} />
          </button>
        </section>
      </main>

      <footer>
        <div className="footer-brand">
          <BrandMark size={30} />
          <strong>{brandName}</strong>
        </div>
        <p>面向未来的编程学习与教学空间</p>
        <span>© {new Date().getFullYear()} STEM Learning Platform</span>
      </footer>

      <LoginDialog
        initialRole={loginRole}
        onClose={closeLogin}
        open={loginOpen}
      />
    </div>
  );
}
