import {
  ChevronDown,
  FolderOpen,
  Pencil,
  Play,
  Save,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

import { BrandMark, useTheme } from './theme';
import './editor-ui.css';

export type EditorButtonTone = 'ghost' | 'neutral' | 'primary' | 'success';

export function EditorButton({
  children,
  className = '',
  tone = 'neutral',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: EditorButtonTone;
}) {
  return (
    <button
      className={`stem-editor-button stem-editor-button-${tone} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function EditorShell({
  headerActions,
  children,
  menus,
  notice,
  onOpenProjects,
  onSave,
  saveDisabled = false,
  saveTitle,
  sidebar,
  status,
  title,
  toolbar,
  titleControl,
}: {
  headerActions?: ReactNode;
  children: ReactNode;
  menus?: ReactNode;
  notice?: string;
  onOpenProjects?: () => void;
  onSave: () => Promise<void> | void;
  saveDisabled?: boolean;
  saveTitle?: string;
  sidebar: ReactNode;
  status: string;
  title: string;
  toolbar?: ReactNode;
  titleControl: ReactNode;
}) {
  return (
    <div className="stem-editor-shell">
      <header aria-label={title} className="stem-editor-header">
        <div className="stem-editor-header-leading">
          <div className="stem-editor-brand-mark" title={title}>
            <BrandMark size={28} />
          </div>
          <EditorSettingsMenu />
          {menus}
        </div>
        <div className="stem-editor-title-slot">{titleControl}</div>
        <div className="stem-editor-header-actions">
          <button
            aria-label="快速保存"
            className="stem-editor-quick-save"
            disabled={saveDisabled}
            onClick={() => void onSave()}
            title={saveTitle ?? status}
            type="button"
          >
            <Save size={18} />
            <span>保存</span>
          </button>
          {headerActions}
          {onOpenProjects && (
            <button
              aria-label="我的作品"
              className="stem-editor-works-button"
              onClick={onOpenProjects}
              type="button"
            >
              <FolderOpen size={17} />
              <span>我的作品</span>
            </button>
          )}
        </div>
      </header>
      <main className="stem-editor-main">
        <section className="stem-editor-primary">
          {toolbar && <div className="stem-editor-toolbar">{toolbar}</div>}
          <div className="stem-editor-content">{children}</div>
        </section>
        <aside className="stem-editor-sidebar">{sidebar}</aside>
      </main>
      {notice && (
        <div aria-live="polite" className="stem-editor-notice" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

export function EditorMenu({
  children,
  icon,
  label,
}: {
  children: ReactNode;
  icon: ReactNode;
  label: string;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!detailsRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open]);

  return (
    <details
      className="stem-editor-menu"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      open={open}
      ref={detailsRef}
    >
      <summary>
        {icon}
        <span>{label}</span>
        <ChevronDown size={13} />
      </summary>
      <div
        className="stem-editor-menu-actions"
        onClick={(event) => {
          if ((event.target as Element).closest('button')) setOpen(false);
        }}
      >
        {children}
      </div>
    </details>
  );
}

export function EditorMenuItem({
  children,
  icon,
  onClick,
}: {
  children: ReactNode;
  icon?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} type="button">
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function EditorFileMenu({
  onExport,
  onImport,
  onNew,
  onOpenProjects,
  onSave,
}: {
  onExport: () => Promise<void> | void;
  onImport: (file: File) => Promise<void> | void;
  onNew: () => void;
  onOpenProjects: () => void;
  onSave: () => Promise<void> | void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <EditorMenu icon={<FolderOpen size={16} />} label="文件">
      <EditorMenuItem onClick={onNew}>新作品</EditorMenuItem>
      <EditorMenuItem onClick={onOpenProjects}>打开我的项目</EditorMenuItem>
      <EditorMenuItem onClick={() => void onSave()}>立即保存</EditorMenuItem>
      <EditorMenuItem onClick={() => inputRef.current?.click()}>
        从电脑中加载项目
      </EditorMenuItem>
      <EditorMenuItem onClick={() => void onExport()}>
        保存到电脑
      </EditorMenuItem>
      <input
        accept=".json,.py,.cpp,application/json,text/plain"
        aria-label="选择本地项目文件"
        className="stem-project-file-input"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void onImport(file);
        }}
        ref={inputRef}
        type="file"
      />
    </EditorMenu>
  );
}

export function EditorEditMenu({
  onRedo,
  onUndo,
}: {
  onRedo: () => void;
  onUndo: () => void;
}) {
  return (
    <EditorMenu icon={<Pencil size={16} />} label="编辑">
      <EditorMenuItem onClick={onUndo}>撤销</EditorMenuItem>
      <EditorMenuItem onClick={onRedo}>重做</EditorMenuItem>
    </EditorMenu>
  );
}

function EditorSettingsMenu() {
  const { mode, toggleTheme } = useTheme();
  const dark = mode === 'dark';
  return (
    <EditorMenu icon={<Settings size={16} />} label="设置">
      <EditorMenuItem onClick={toggleTheme}>
        {dark ? '切换为浅色主题' : '切换为深色主题'}
      </EditorMenuItem>
    </EditorMenu>
  );
}

export function EditorSidebarPanel({
  actions,
  children,
  className = '',
  icon,
  title,
}: {
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  title: string;
}) {
  return (
    <section className={`stem-editor-panel ${className}`.trim()}>
      <header className="stem-editor-panel-header">
        <div className="stem-editor-panel-title">
          {icon}
          <span>{title}</span>
        </div>
        {actions}
      </header>
      <div className="stem-editor-panel-body">{children}</div>
    </section>
  );
}

export function SegmentedControl<T extends string>({
  className = '',
  onChange,
  options,
  value,
}: {
  className?: string;
  onChange: (value: T) => void;
  options: Array<{ label: string; value: T }>;
  value: T;
}) {
  return (
    <div
      aria-label="编辑器模式"
      className={`stem-segmented-control ${className}`.trim()}
      role="group"
    >
      {options.map((option) => (
        <button
          aria-pressed={value === option.value}
          className="stem-segmented-item"
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface EditorProjectSummary {
  id: string;
  local?: boolean;
  name: string;
  revision: number;
}

export function ProjectList({
  activeProjectId,
  emptyText = '暂无项目',
  onOpen,
  projects,
}: {
  activeProjectId?: string;
  emptyText?: string;
  onOpen: (project: EditorProjectSummary) => void;
  projects: EditorProjectSummary[];
}) {
  return (
    <details className="stem-project-panel" open>
      <summary>
        <span className="stem-project-heading">
          <FolderOpen size={17} />
          我的项目
        </span>
        <span className="stem-project-count">{projects.length}</span>
      </summary>
      <div className="stem-project-list">
        {projects.map((project) => (
          <button
            aria-current={activeProjectId === project.id ? 'true' : undefined}
            className="stem-project-item"
            key={`${project.local}-${project.id}`}
            onClick={() => onOpen(project)}
            type="button"
          >
            <span className="stem-project-item-name">{project.name}</span>
            <span className="stem-project-item-meta">
              <span>{project.local ? '浏览器本地' : '账号'}</span>
              <span>修订 {project.revision}</span>
            </span>
          </button>
        ))}
        {projects.length === 0 && (
          <div className="stem-project-empty">{emptyText}</div>
        )}
      </div>
    </details>
  );
}

export function EditorProjectsDialog({
  activeProjectId,
  onClose,
  onOpen,
  open,
  projects,
  onRun,
  sourceMode,
}: {
  activeProjectId?: string;
  onClose: () => void;
  onOpen: (project: EditorProjectSummary) => void;
  open: boolean;
  projects: EditorProjectSummary[];
  onRun?: (project: EditorProjectSummary) => void;
  sourceMode: 'account' | 'local';
}) {
  const [keyword, setKeyword] = useState('');
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, open]);

  if (!open) return null;

  const visible = projects.filter(
    (project) =>
      (sourceMode === 'local' ? project.local : !project.local) &&
      project.name.toLowerCase().includes(keyword.trim().toLowerCase()),
  );

  return (
    <div
      className="stem-project-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <section
        aria-label="我的项目"
        aria-modal="true"
        className="stem-project-dialog"
        role="dialog"
      >
        <header>
          <div>
            <h2>我的作品</h2>
          </div>
          <label className="stem-project-search">
            <Search size={15} />
            <input
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索作品"
              value={keyword}
            />
          </label>
          <button
            aria-label="关闭我的项目"
            className="stem-project-dialog-close"
            onClick={onClose}
            type="button"
          >
            <X size={19} />
          </button>
        </header>
        <div className="stem-project-dialog-list">
          {visible.map((project) => (
            <article
              aria-current={activeProjectId === project.id ? 'true' : undefined}
              className="stem-project-dialog-item"
              key={`${project.local}-${project.id}`}
            >
              <span>
                <strong>{project.name}</strong>
                <small>
                  {sourceMode === 'local' ? '浏览器本地' : '账号'} · 修订{' '}
                  {project.revision}
                </small>
              </span>
              <span className="stem-project-dialog-actions">
                {onRun && (
                  <button
                    onClick={() => {
                      onRun(project);
                      onClose();
                    }}
                    type="button"
                  >
                    <Play size={13} /> 运行
                  </button>
                )}
                <button
                  onClick={() => {
                    onOpen(project);
                    onClose();
                  }}
                  type="button"
                >
                  继续编辑
                </button>
              </span>
            </article>
          ))}
          {visible.length === 0 && (
            <div className="stem-project-dialog-empty">
              {sourceMode === 'local'
                ? '本机还没有保存作品'
                : '账号下还没有作品'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
