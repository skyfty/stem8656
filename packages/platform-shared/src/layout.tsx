import {
  ArrowRight,
  BookOpen,
  Blocks,
  Brain,
  Braces,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Crown,
  FolderKanban,
  GraduationCap,
  Heart,
  Home,
  LayoutDashboard,
  Library,
  LoaderCircle,
  LogOut,
  Menu,
  Rocket,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

import { api } from './api';
import { useAuth } from './auth';
import { editorOptions } from './editor-launcher';
import { BrandMark, brandName, ThemeToggle } from './theme';

import './portal.css';

const teacherGroups = [
  {
    label: '教学工作台',
    items: [
      { icon: LayoutDashboard, label: '概览', to: '/home' },
      { icon: Library, label: '全部课件', to: '/resources/all' },
      { icon: BookOpen, label: '我的课件', to: '/resources/mine' },
      { icon: Heart, label: '我的收藏', to: '/resources/favorites' },
      { icon: Brain, label: '我的题库', to: '/question-bank/packages' },
      { icon: ClipboardCheck, label: '人工判题', to: '/grading' },
      { icon: CheckCircle2, label: '评测考试', to: '/exams' },
    ],
  },
  {
    label: '学生与成长',
    items: [
      { icon: Users, label: '我的学生', to: '/students' },
      { icon: Star, label: '邀请学生', to: '/students/invite' },
      { icon: GraduationCap, label: '注册学生', to: '/students/register' },
      { icon: Crown, label: '教研活动', to: '/training/activities' },
      { icon: Sparkles, label: '我的培训', to: '/training/mine' },
    ],
  },
  {
    label: '创作空间',
    items: [{ icon: FolderKanban, label: '作品管理', to: '/projects' }],
  },
];

const studentNav = [
  { icon: Home, label: '首页', to: '/home' },
  { icon: BookOpen, label: '课程', to: '/courses' },
  { icon: Brain, label: '题库', to: '/question-bank' },
  { icon: CheckCircle2, label: '考试', to: '/exams' },
  { icon: Rocket, label: '作品', to: '/editors' },
];

const editorMenuIcons = {
  cpp: Code2,
  python: Braces,
  scratch: Blocks,
};

function StudentEditorMenu() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function launch(kind: string) {
    setLoading(kind);
    setError('');
    try {
      const session = await api<{ launchUrl: string }>('/editor-sessions', {
        body: JSON.stringify({ kind }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '编辑器启动失败');
    } finally {
      setLoading('');
    }
  }

  return (
    <div className="student-editor-menu" ref={menuRef}>
      <button
        aria-controls="student-editor-menu-panel"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="打开编程环境菜单"
        className={`student-editor-menu-trigger${open ? ' is-open' : ''}`}
        onClick={() => {
          setError('');
          setOpen((value) => !value);
        }}
        title="编程环境"
        type="button"
      >
        <Code2 size={21} />
      </button>
      {open && (
        <div
          aria-label="编程环境"
          className="student-editor-bubble"
          id="student-editor-menu-panel"
          role="menu"
        >
          <div className="student-editor-bubble-heading">
            <span aria-hidden="true">✦</span>
            <div>
              <strong>今天想做什么？</strong>
              <small>挑一个编程环境出发吧</small>
            </div>
          </div>
          <div className="student-editor-bubble-options">
            {editorOptions.map((editor) => {
              const Icon = editorMenuIcons[editor.kind as keyof typeof editorMenuIcons];
              return (
                <button
                  aria-label={`进入${editor.label}`}
                  className={`student-editor-bubble-option editor-${editor.kind}`}
                  disabled={Boolean(loading)}
                  key={editor.kind}
                  onClick={() => void launch(editor.kind)}
                  role="menuitem"
                  type="button"
                >
                  <span className="student-editor-bubble-icon">
                    <Icon size={20} />
                  </span>
                  <span>
                    <strong>{editor.label}</strong>
                    <small>{editor.description}</small>
                  </span>
                  {loading === editor.kind ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <ArrowRight size={17} />
                  )}
                </button>
              );
            })}
          </div>
          {error && <p className="student-editor-bubble-error">{error}</p>}
        </div>
      )}
    </div>
  );
}

export function RobotBuddy({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`robot-buddy ${className}`.trim()}
      viewBox="0 0 160 170"
    >
      <defs>
        <linearGradient id="robotBody" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#67e8f9" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id="robotFace" x1="0" x2="1">
          <stop offset="0" stopColor="#ecfeff" />
          <stop offset="1" stopColor="#dbeafe" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="82" fill="#fde68a" opacity=".55" r="74" />
      <path d="M72 25h16l4 18H68z" fill="#fb7185" />
      <circle cx="80" cy="19" fill="#fbbf24" r="10" />
      <rect
        fill="url(#robotBody)"
        height="76"
        rx="25"
        stroke="#1d4ed8"
        strokeWidth="5"
        width="104"
        x="28"
        y="42"
      />
      <rect
        fill="url(#robotFace)"
        height="48"
        rx="17"
        width="76"
        x="42"
        y="55"
      />
      <circle cx="64" cy="78" fill="#0f766e" r="6" />
      <circle cx="96" cy="78" fill="#0f766e" r="6" />
      <path
        d="M64 91c9 10 23 10 32 0"
        fill="none"
        stroke="#0f766e"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <rect fill="#f59e0b" height="50" rx="18" width="66" x="47" y="113" />
      <path
        d="M47 127H27M113 127h20"
        stroke="#1d4ed8"
        strokeLinecap="round"
        strokeWidth="8"
      />
      <circle cx="24" cy="127" fill="#fb7185" r="9" />
      <circle cx="136" cy="127" fill="#fb7185" r="9" />
      <path
        d="M58 133h14M88 133h14"
        stroke="#fff7ed"
        strokeLinecap="round"
        strokeWidth="5"
      />
    </svg>
  );
}

export function StudentCornerScene() {
  return (
    <>
      <svg
        aria-hidden="true"
        className="student-ambient-doodles"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        viewBox="0 0 1440 900"
      >
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M54 181c10-25 39-29 51-8 18-12 43 3 39 25H70c-19 0-26-10-16-17Z"
            fill="#f8feff"
            stroke="#b9dedb"
            strokeWidth="3"
          />
          <path
            d="M112 205c10-17 35-16 43 3M249 736c28-25 64-18 78 13 30-8 52 20 35 45-48 9-85 7-119-2-28-7-23-42 6-56Z"
            fill="#f9fdff"
            stroke="#c7e0e8"
            strokeWidth="3"
          />
          <path
            d="M1261 206 1355 160l-38 78-22-20-34-12Z"
            fill="#f7fcff"
            stroke="#bcdbe4"
            strokeWidth="3"
          />
          <path
            d="m1261 206 34 12-20 20M1329 367c31-19 68-9 84 20"
            stroke="#c7dce7"
            strokeDasharray="7 11"
            strokeWidth="3"
          />
          <path
            d="M46 527c27-28 58-25 79-2 20 22 9 58-21 65-35 9-70-25-58-63Z"
            fill="#f9feff"
            stroke="#c6e3e6"
            strokeWidth="3"
          />
          <ellipse
            cx="85"
            cy="558"
            rx="70"
            ry="17"
            stroke="#eadba8"
            strokeWidth="3"
            transform="rotate(-15 85 558)"
          />
          <path
            d="M191 809c59-25 104 2 139 31M1075 719c58 28 108 19 155-20"
            stroke="#c9e2e8"
            strokeDasharray="6 12"
            strokeWidth="3"
          />
        </g>
        <g fill="#ebd897">
          <path d="m146 295 4 12 12 4-12 4-4 12-4-12-12-4 12-4 4-12Z" />
          <path d="m1191 361 3 9 9 3-9 3-3 9-3-9-9-3 9-3 3-9Z" />
          <path d="m91 95 3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8Z" />
        </g>
        <g fill="#b7ded8">
          <path d="m1360 586 3 9 9 3-9 3-3 9-3-9-9-3 9-3 3-9Z" />
          <path d="m311 116 2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7Z" />
        </g>
        <g fill="#d4e2f0">
          <circle cx="189" cy="242" r="4" />
          <circle cx="1177" cy="96" r="4" />
          <circle cx="1298" cy="657" r="4" />
          <circle cx="376" cy="685" r="4" />
        </g>
        <path
          d="M104 727c22-21 58-21 78 4M499 133c16-13 37-9 45 8"
          stroke="#badfda"
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>
      <div aria-hidden="true" className="student-corner-scene">
        <svg
          className="student-corner-art"
          fill="none"
          viewBox="0 0 340 280"
        >
        <defs>
          <radialGradient id="studentCornerGlow">
            <stop offset="0" stopColor="#dff8f4" stopOpacity=".78" />
            <stop offset="1" stopColor="#dff8f4" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="studentCornerPlanet" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#f0ffff" />
            <stop offset="1" stopColor="#c9efeb" />
          </linearGradient>
          <linearGradient id="studentCornerRocket" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#f8fdff" />
            <stop offset="1" stopColor="#d9ecf7" />
          </linearGradient>
        </defs>
        <ellipse cx="238" cy="148" fill="url(#studentCornerGlow)" rx="102" ry="94" />
        <path
          d="M35 211c68-50 147-90 269-125"
          stroke="#b7d9df"
          strokeDasharray="5 9"
          strokeLinecap="round"
          strokeWidth="2"
        />
        <g>
          <circle
            cx="246"
            cy="145"
            fill="url(#studentCornerPlanet)"
            r="55"
            stroke="#addbd7"
            strokeWidth="2.5"
          />
          <ellipse
            cx="246"
            cy="145"
            rx="82"
            ry="19"
            stroke="#ecdba9"
            strokeWidth="3"
            transform="rotate(-18 246 145)"
          />
          <path
            d="M216 120c9-9 23-8 31 1M238 167c7-4 14-4 21 0"
            stroke="#c2e5e1"
            strokeLinecap="round"
            strokeWidth="4"
          />
        </g>
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M81 171c20-14 48-17 66 0"
            fill="#f7fcff"
            stroke="#b9d9e4"
            strokeWidth="3"
          />
          <path
            d="M81 171c19-8 47-8 66 0v44c-20-11-47-11-66 0v-44Z"
            fill="#f8feff"
            stroke="#b9d9e4"
            strokeWidth="3"
          />
          <path d="M114 164v46" stroke="#c3dfe8" strokeWidth="2.5" />
          <path
            d="M92 181h14M122 181h14"
            stroke="#d6e8ee"
            strokeWidth="2.5"
          />
        </g>
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M139 77c17-22 38-23 55 0 12 17 12 38 2 56l-28 18-29-18c-11-20-11-40 0-56Z"
            fill="url(#studentCornerRocket)"
            stroke="#b9d9e4"
            strokeWidth="3"
            transform="rotate(18 168 114)"
          />
          <circle
            cx="168"
            cy="97"
            r="10"
            fill="#e4f8f5"
            stroke="#a9d8d4"
            strokeWidth="3"
            transform="rotate(18 168 114)"
          />
          <path
            d="m142 113-15 17 19-4M190 119l16 16-20-3"
            fill="#f9ecc4"
            stroke="#e7d49d"
            strokeWidth="3"
            transform="rotate(18 168 114)"
          />
          <path
            d="M158 151c4 15 10 25 11 36 6-10 9-21 8-36"
            fill="#fff4cf"
            stroke="#ead59b"
            strokeWidth="3"
            transform="rotate(18 168 114)"
          />
        </g>
        <g fill="#f0d98d">
          <path d="m54 89 3 9 9 3-9 3-3 9-3-9-9-3 9-3 3-9Z" />
          <path d="m300 69 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z" />
        </g>
        <path
          d="m65 128 2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z"
          fill="#a9ddd7"
        />
        <circle cx="55" cy="201" fill="#e8d8a8" r="3" />
        <circle cx="208" cy="47" fill="#b9dfe4" r="3" />
        </svg>
      </div>
    </>
  );
}

function TeacherShell({ children }: { children: React.ReactNode }) {
  const { logout, membership, user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="teacher-shell">
      <header className="teacher-topbar">
        <button
          aria-label="打开菜单"
          className="icon-button teacher-menu-button"
          onClick={() => setOpen((value) => !value)}
          type="button"
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className="brand-lockup">
          <span className="brand-mark-wrap">
            <BrandMark size={34} />
          </span>
          <span>
            <strong>{brandName}</strong>
            <small>教师成长工作台</small>
          </span>
        </div>
        <div className="teacher-user">
          <div>
            <strong>{user?.name}</strong>
            <small>{membership?.organizationName} · 教师</small>
          </div>
          <ThemeToggle />
          <button className="soft-button" onClick={logout} type="button">
            <LogOut size={16} /> 退出
          </button>
        </div>
      </header>
      <div className="teacher-layout">
        <aside className={`teacher-sidebar ${open ? 'is-open' : ''}`}>
          <div className="teacher-sidebar-note">
            <Sparkles size={18} />
            <span>
              <strong>教学灵感站</strong>
              <small>今天也为孩子们点亮一颗星</small>
            </span>
          </div>
          {teacherGroups.map((group) => (
            <section className="nav-group" key={group.label}>
              <h2>{group.label}</h2>
              <nav>
                {group.items.map((item) => (
                  <NavLink
                    className={({ isActive }) =>
                      `teacher-nav-link ${isActive ? 'is-active' : ''}`
                    }
                    key={item.to}
                    onClick={() => setOpen(false)}
                    to={item.to}
                  >
                    <item.icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </nav>
            </section>
          ))}
        </aside>
        <main className="teacher-main">{children}</main>
      </div>
    </div>
  );
}

function StudentShell({ children }: { children: React.ReactNode }) {
  const { membership, user } = useAuth();
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const [navIndicator, setNavIndicator] = useState({
    left: 0,
    ready: false,
    width: 0,
  });
  const isExamWorkspace =
    location.pathname === '/exams' ||
    /^\/attempts\/[^/]+$/.test(location.pathname);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const updateIndicator = () => {
      const active = nav.querySelector<HTMLElement>('.student-pill.is-active');
      const navRect = nav.getBoundingClientRect();
      const activeRect = active?.getBoundingClientRect();
      if (!activeRect || navRect.width === 0 || activeRect.width === 0) {
        setNavIndicator((current) =>
          current.ready ? { ...current, ready: false } : current,
        );
        return;
      }
      setNavIndicator({
        left: activeRect.left - navRect.left,
        ready: true,
        width: activeRect.width,
      });
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(nav);
    window.addEventListener('resize', updateIndicator);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateIndicator);
    };
  }, [location.pathname]);

  return (
    <div
      className={`student-shell${
        isExamWorkspace ? ' is-exam-workspace' : ''
      }`}
    >
      {!isExamWorkspace && (
        <header className="student-topbar">
        <NavLink className="student-brand" to="/home">
          <BrandMark size={38} />
          <span>
            <strong>学习星球</strong>
            <small>{brandName}</small>
          </span>
        </NavLink>
        <nav aria-label="学习导航" className="student-pill-nav" ref={navRef}>
          <span
            aria-hidden="true"
            className={`student-pill-indicator${
              navIndicator.ready ? ' is-ready' : ''
            }`}
            style={{
              left: navIndicator.left,
              width: navIndicator.width,
            }}
          />
          {studentNav.map((item) => (
            <NavLink
              className={({ isActive }) =>
                `student-pill ${isActive ? 'is-active' : ''}`
              }
              key={item.to}
              to={item.to}
            >
              <item.icon size={20} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="student-user-chip">
          <StudentEditorMenu />
          <NavLink
            aria-label="打开我的页面"
            className={({ isActive }) =>
              `student-profile-link${isActive ? 'is-active' : ''}`
            }
            to="/profile"
          >
            <div className="student-avatar">
              {user?.name?.slice(0, 1) ?? '星'}
            </div>
            <span>
              <strong>{user?.name}</strong>
              <small>{membership?.organizationName}</small>
            </span>
          </NavLink>
          <ThemeToggle />
        </div>
        </header>
      )}
      <main className="student-main">{children}</main>
      {!isExamWorkspace && (
        <nav aria-label="移动端学习导航" className="student-bottom-nav">
        {studentNav.slice(0, 2).map((item) => (
          <NavLink
            className={({ isActive }) =>
              `student-bottom-link ${isActive ? 'is-active' : ''}`
            }
            key={item.to}
            to={item.to}
          >
            <item.icon size={20} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <NavLink className="student-create-button" to="/editors">
          <Rocket size={22} />
          <span>创作</span>
        </NavLink>
        {studentNav
          .filter((item) => item.to !== '/editors')
          .slice(2)
          .map((item) => (
            <NavLink
              className={({ isActive }) =>
                `student-bottom-link ${isActive ? 'is-active' : ''}`
              }
              key={item.to}
              to={item.to}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
      <StudentCornerScene />
    </div>
  );
}

export function AppShell({
  portal,
  children,
}: {
  children: React.ReactNode;
  portal: 'student' | 'teacher';
}) {
  return portal === 'teacher' ? (
    <TeacherShell>{children}</TeacherShell>
  ) : (
    <StudentShell>{children}</StudentShell>
  );
}
