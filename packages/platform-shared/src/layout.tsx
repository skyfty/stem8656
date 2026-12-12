import {
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  FolderKanban,
  GraduationCap,
  Heart,
  Home,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Rocket,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

import { useAuth } from './auth';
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
    <div className="student-shell">
      <header className="student-topbar">
        <NavLink className="student-brand" to="/home">
          <BrandMark size={38} />
          <span>
            <strong>学习星球</strong>
            <small>{brandName}</small>
          </span>
        </NavLink>
        <nav
          aria-label="学习导航"
          className="student-pill-nav"
          ref={navRef}
        >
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
              <item.icon size={16} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="student-user-chip">
          <NavLink
            aria-label="打开我的页面"
            className={({ isActive }) =>
              `student-profile-link${isActive ? ' is-active' : ''}`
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
      <main className="student-main">{children}</main>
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
