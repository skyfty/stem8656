import {
  BookOpen,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';

import { useAuth } from './auth';
import { BrandMark, brandName, ThemeToggle } from './theme';

const teacherNav = [
  { icon: LayoutDashboard, label: '概览', to: '/home' },
  { icon: BookOpen, label: '课程资源', to: '/courses' },
  { icon: Boxes, label: '题库', to: '/question-bank' },
  { icon: ClipboardCheck, label: '评测考试', to: '/exams' },
  { icon: Users, label: '班级学生', to: '/classes' },
  { icon: CheckCircle2, label: '阅卷中心', to: '/grading' },
  { icon: GraduationCap, label: '编程环境', to: '/editors' },
];

const studentNav = [
  { icon: LayoutDashboard, label: '首页', to: '/home' },
  { icon: BookOpen, label: '课程', to: '/courses' },
  { icon: Boxes, label: '题库', to: '/question-bank' },
  { icon: ClipboardCheck, label: '考试', to: '/exams' },
  { icon: GraduationCap, label: '编程环境', to: '/editors' },
];

export function AppShell({
  children,
  portal,
}: {
  children: React.ReactNode;
  portal: 'student' | 'teacher';
}) {
  const { logout, membership, user } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = portal === 'teacher' ? teacherNav : studentNav;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            aria-label="打开菜单"
            className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
            onClick={() => setOpen((value) => !value)}
            type="button"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <BrandMark size={36} />
          <div>
            <div className="font-semibold">{brandName}</div>
            <div className="text-xs text-slate-500">
              {portal === 'teacher' ? '教师工作台' : '学员学习中心'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-medium">{user?.name}</div>
            <div className="text-xs text-slate-500">
              {membership?.organizationName} · {membership?.role}
            </div>
          </div>
          <ThemeToggle />
          <button
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
            onClick={logout}
            type="button"
          >
            <LogOut size={16} />
            退出
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        <aside
          className={`fixed inset-y-16 left-0 z-10 w-60 border-r border-slate-200 bg-white p-3 transition-transform lg:static lg:translate-x-0 ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <nav className="space-y-1">
            {nav.map((item) => (
              <NavLink
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                    isActive
                      ? 'bg-blue-50 font-medium text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
                key={item.to}
                onClick={() => setOpen(false)}
                to={item.to}
              >
                <item.icon size={18} />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
