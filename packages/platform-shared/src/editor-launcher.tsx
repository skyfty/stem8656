import {
  ArrowRight,
  Blocks,
  Braces,
  Code2,
  FolderKanban,
  LoaderCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { api } from './api';

export const editorOptions = [
  {
    description: '积木动画与游戏创作',
    icon: Blocks,
    kind: 'scratch',
    label: 'Scratch 积木编程',
  },
  {
    description: '积木与代码双模式',
    icon: Braces,
    kind: 'python',
    label: 'Python 双模式环境',
  },
  {
    description: '代码编写与编译运行',
    icon: Code2,
    kind: 'cpp',
    label: 'C++ 代码环境',
  },
];

export function EditorLauncher({
  portal,
  showProjectsLink = true,
}: {
  portal: 'student' | 'teacher';
  showProjectsLink?: boolean;
}) {
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');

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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '编辑器启动失败');
    } finally {
      setLoading('');
    }
  }

  return (
    <div>
      <h1 className="mb-5 text-2xl font-semibold">编程环境</h1>
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="editor-compact-list">
        {editorOptions.map((editor) => (
          <article className="editor-compact-item" key={editor.kind}>
            <div className="editor-compact-icon">
              <editor.icon size={21} />
            </div>
            <div className="editor-compact-copy">
              <h2>{editor.label}</h2>
              <p>{editor.description}</p>
            </div>
            <button
              aria-label={`进入${editor.label}`}
              className="editor-compact-enter"
              disabled={loading === editor.kind}
              onClick={() => launch(editor.kind)}
              title={`进入${editor.label}`}
              type="button"
            >
              {loading === editor.kind ? (
                <LoaderCircle className="spin" size={17} />
              ) : (
                <ArrowRight size={18} />
              )}
            </button>
          </article>
        ))}
      </div>
      {showProjectsLink && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-white p-5">
          <div>
            <div className="font-medium">已经创作过作品？</div>
            <div className="mt-1 text-sm text-slate-500">
              打开、运行或继续编辑保存在账号中的作品。
            </div>
          </div>
          <Link
            className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700"
            to="/projects"
          >
            <FolderKanban size={16} />
            管理我的作品
          </Link>
        </div>
      )}
    </div>
  );
}
