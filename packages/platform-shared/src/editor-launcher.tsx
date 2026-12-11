import { Blocks, Braces, Code2, ExternalLink } from 'lucide-react';
import { useState } from 'react';

import { api } from './api';

const editors = [
  {
    description: '完整积木、角色、造型、声音和实时舞台。',
    icon: Blocks,
    kind: 'scratch',
    label: 'Scratch 积木编程',
  },
  {
    description: '积木生成 Python，也可切换到代码模式。',
    icon: Braces,
    kind: 'python',
    label: 'Python 双模式环境',
  },
  {
    description: '独立 Monaco 编辑器，调用 Compiler Explorer 编译运行。',
    icon: Code2,
    kind: 'cpp',
    label: 'C++ 代码环境',
  },
];

export function EditorLauncher({ portal }: { portal: 'student' | 'teacher' }) {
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
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">编程环境</h1>
        <p className="mt-1 text-sm text-slate-500">
          三个编程环境均作为独立应用打开。也可以从各自域名直接进入游客模式。
        </p>
      </div>
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {editors.map((editor) => (
          <article
            className="flex min-h-56 flex-col rounded-xl border border-slate-200 bg-white p-6"
            key={editor.kind}
          >
            <div className="w-fit rounded-xl bg-blue-50 p-3 text-blue-700">
              <editor.icon size={26} />
            </div>
            <h2 className="mt-4 text-lg font-semibold">{editor.label}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">
              {editor.description}
            </p>
            <button
              className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
              disabled={loading === editor.kind}
              onClick={() => launch(editor.kind)}
              type="button"
            >
              <ExternalLink size={15} />
              {loading === editor.kind ? '正在启动…' : `打开${portal === 'teacher' ? '教师工作区' : '学习环境'}`}
            </button>
          </article>
        ))}
      </div>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
        未登录时可从三个编辑器域名直接使用游客模式，项目保存在当前浏览器 IndexedDB。
      </div>
    </div>
  );
}
