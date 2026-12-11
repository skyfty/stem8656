import type { EditorProject } from '@stem86/editor-sdk';

import Editor from '@monaco-editor/react';
import {
  EditorButton,
  EditorEditMenu,
  EditorFileMenu,
  EditorProjectsDialog,
  EditorSidebarPanel,
  EditorShell,
  useTheme,
} from '@stem86/platform-shared';
import {
  downloadProjectFile,
  exchangeTicket,
  getAccountProject,
  getEditorToken,
  listAccountProjects,
  listLocalProjects,
  readProjectFile,
  saveProject,
  ticketFromUrl,
} from '@stem86/editor-sdk';
import { Keyboard, Play, SquareTerminal, Trash2 } from 'lucide-react';
import type { editor } from 'monaco-editor';
import { useEffect, useRef, useState } from 'react';

interface CppContent {
  code: string;
  compilerArgs: string;
  executionArgs: string;
  stdin: string;
}

const starter: CppContent = {
  code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello C++" << endl;\n    return 0;\n}\n',
  compilerArgs: '',
  executionArgs: '',
  stdin: '',
};

async function requestRun(input: CppContent) {
  const token = getEditorToken();
  const response = await fetch('/api/v1/judge/run', {
    body: JSON.stringify({
      code: input.code,
      compilerArgs: input.compilerArgs,
      executionArgs: input.executionArgs,
      language: 'cpp',
      stdin: input.stdin,
    }),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    method: 'POST',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code) {
    throw new Error(body.error ?? body.message ?? `HTTP ${response.status}`);
  }
  return body.data as {
    compile?: string;
    status: string;
    stderr?: string;
    stdout?: string;
  };
}

export function App() {
  const editorRef = useRef<editor.IStandaloneCodeEditor>();
  const [content, setContent] = useState<CppContent>(starter);
  const [projects, setProjects] = useState<
    Array<EditorProject & { local?: boolean }>
  >([]);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectId, setProjectId] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState('HelloC++');
  const [output, setOutput] = useState('');
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [pendingRun, setPendingRun] = useState(false);
  const { mode } = useTheme();

  useEffect(() => {
    async function initialize() {
      if (ticketFromUrl()) {
        try {
          const session = await exchangeTicket();
          if (session?.projectId) {
            const project = await getAccountProject(session.projectId);
            if (project) openProject(project, session.projectAction === 'run');
          }
        } catch (error) {
          setMessage(error instanceof Error ? error.message : '启动票据无效');
        }
      }
      await refreshProjects();
    }
    void initialize();
  }, []);

  useEffect(() => {
    if (!pendingRun || !content.code) return;
    setPendingRun(false);
    void run();
  }, [pendingRun, content.code]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  async function refreshProjects() {
    try {
      const [local, account] = await Promise.all([
        listLocalProjects('cpp'),
        listAccountProjects('cpp').catch(() => []),
      ]);
      setProjects([
        ...local.map((item) => ({ ...item, local: true })),
        ...account.map((item) => ({ ...item, local: false })),
      ]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '项目列表加载失败');
    }
  }

  function openProject(project: EditorProject, runAfter = false) {
    setProjectsOpen(false);
    setContent({ ...starter, ...(project.content as unknown as CppContent) });
    setProjectId(project.id);
    setRevision(project.revision);
    setName(project.name);
    setOutput('');
    setPreviewMode(runAfter);
    setPendingRun(runAfter);
  }

  function newProject() {
    setContent(starter);
    setProjectId(undefined);
    setRevision(0);
    setName('HelloC++');
    setOutput('');
    setPreviewMode(false);
  }

  function normalizeImportedContent(
    input: Record<string, unknown>,
  ): CppContent {
    const keys: Array<keyof CppContent> = [
      'code',
      'compilerArgs',
      'executionArgs',
      'stdin',
    ];
    for (const key of keys) {
      if (input[key] !== undefined && typeof input[key] !== 'string') {
        throw new Error(`C++ 项目的 ${key} 字段格式无效`);
      }
    }
    return {
      code: typeof input.code === 'string' ? input.code : starter.code,
      compilerArgs:
        typeof input.compilerArgs === 'string' ? input.compilerArgs : '',
      executionArgs:
        typeof input.executionArgs === 'string' ? input.executionArgs : '',
      stdin: typeof input.stdin === 'string' ? input.stdin : '',
    };
  }

  async function loadLocalFile(file: File) {
    try {
      const imported = await readProjectFile(file, 'cpp');
      setContent(normalizeImportedContent(imported.content));
      setProjectId(undefined);
      setRevision(0);
      setName(imported.name);
      setOutput('');
      setMessage(
        imported.source === 'source-file'
          ? '已从 C++ 源码文件加载，保存后将创建新项目'
          : '已从本地项目文件加载，保存后将创建新项目',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '项目文件加载失败');
    }
  }

  function exportLocalFile() {
    try {
      const fileName = downloadProjectFile({
        content: content as unknown as Record<string, unknown>,
        kind: 'cpp',
        name,
      });
      setMessage(`已导出 ${fileName}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '项目文件导出失败');
    }
  }

  async function save() {
    const savesToAccount = Boolean(getEditorToken());
    try {
      const project = await saveProject({
        content: content as unknown as Record<string, unknown>,
        id: projectId,
        kind: 'cpp',
        name,
        revision,
      });
      setProjectId(project.id);
      setRevision(project.revision);
      setMessage(savesToAccount ? '已保存到账号' : '已保存到浏览器本地');
      await refreshProjects();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败');
    }
  }

  async function run() {
    setRunning(true);
    setOutput('');
    try {
      const result = await requestRun(content);
      setOutput(
        [result.status, result.compile, result.stdout, result.stderr]
          .filter(Boolean)
          .join('\n'),
      );
    } catch (error) {
      setOutput(error instanceof Error ? error.message : '执行失败');
    } finally {
      setRunning(false);
    }
  }

  function revealProjects() {
    setProjectsOpen(true);
  }

  function undo() {
    editorRef.current?.trigger('toolbar', 'undo', null);
  }

  function redo() {
    editorRef.current?.trigger('toolbar', 'redo', null);
  }

  const accountConnected = Boolean(getEditorToken());

  return (
    <>
      <EditorShell
        menus={
          <>
            <EditorFileMenu
              onExport={exportLocalFile}
              onImport={loadLocalFile}
              onNew={newProject}
              onOpenProjects={revealProjects}
              onSave={save}
            />
            <EditorEditMenu onRedo={redo} onUndo={undo} />
          </>
        }
        notice={message}
        onOpenProjects={revealProjects}
        onSave={save}
        saveDisabled={previewMode}
        saveTitle={accountConnected ? '保存到在线账号' : '保存到当前浏览器'}
        sidebar={
          <>
            <EditorSidebarPanel
              actions={
                <div className="stem-editor-panel-actions">
                  <EditorButton
                    disabled={running}
                    onClick={run}
                    tone="success"
                    type="button"
                  >
                    <Play size={14} /> {running ? '运行中…' : '编译运行'}
                  </EditorButton>
                  <EditorButton
                    aria-label="清除编译与运行输出"
                    onClick={() => setOutput('')}
                    tone="ghost"
                    type="button"
                  >
                    <Trash2 size={14} />
                  </EditorButton>
                </div>
              }
              className="cpp-output-panel"
              icon={<SquareTerminal size={14} />}
              title="编译与运行"
            >
              <pre className="stem-console-output">{output || '尚未运行'}</pre>
            </EditorSidebarPanel>
            <EditorSidebarPanel
              className="cpp-input-panel"
              icon={<Keyboard size={14} />}
              title="标准输入"
            >
              <textarea
                aria-label="程序标准输入"
                className="cpp-stdin"
                onChange={(event) =>
                  setContent({ ...content, stdin: event.target.value })
                }
                placeholder="程序运行时通过 cin 读取的内容"
                value={content.stdin}
              />
            </EditorSidebarPanel>
          </>
        }
        status={
          accountConnected ? '账号已连接' : '游客模式 · 项目保存在当前浏览器'
        }
        title="C++ 在线编程环境"
        toolbar={
          <details className="cpp-run-options">
            <summary>运行参数</summary>
            <div className="cpp-run-options-body">
              <label>
                <span>编译参数</span>
                <input
                  onChange={(event) =>
                    setContent({
                      ...content,
                      compilerArgs: event.target.value,
                    })
                  }
                  placeholder="例如 -O2 -std=c++17"
                  value={content.compilerArgs}
                />
              </label>
              <label>
                <span>执行参数</span>
                <input
                  onChange={(event) =>
                    setContent({
                      ...content,
                      executionArgs: event.target.value,
                    })
                  }
                  placeholder="传给程序的参数"
                  value={content.executionArgs}
                />
              </label>
            </div>
          </details>
        }
        titleControl={
          <input
            aria-label="项目名称"
            className="stem-editor-name-input"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        }
      >
        <div className="cpp-editor-canvas">
          <Editor
            defaultLanguage="cpp"
            height="100%"
            loading={
              <div className="cpp-editor-loading">正在加载代码编辑器…</div>
            }
            onChange={(value) => setContent({ ...content, code: value ?? '' })}
            onMount={(editor) => {
              editorRef.current = editor;
            }}
            options={{ fontSize: 14, minimap: { enabled: false }, readOnly: previewMode }}
            theme={mode === 'dark' ? 'vs-dark' : 'vs'}
            value={content.code}
          />
        </div>
      </EditorShell>
      <EditorProjectsDialog
        activeProjectId={projectId}
        onClose={() => setProjectsOpen(false)}
        onOpen={(project) => openProject(project as EditorProject)}
        onRun={(project) => openProject(project as EditorProject, true)}
        open={projectsOpen}
        projects={projects}
        sourceMode={getEditorToken() ? 'account' : 'local'}
      />
    </>
  );
}
