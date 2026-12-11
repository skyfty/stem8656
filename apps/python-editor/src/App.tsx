import type { EditorProject } from '@stem86/editor-sdk';

import {
  EditorButton,
  EditorEditMenu,
  EditorFileMenu,
  EditorProjectsDialog,
  EditorSidebarPanel,
  EditorShell,
  SegmentedControl,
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
import * as Blockly from 'blockly';
import { pythonGenerator } from 'blockly/python';
import { Braces, Play, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import AceEditor from 'react-ace';
import type ReactAce from 'react-ace/lib/ace';
import 'ace-builds/src-noconflict/mode-python.js';
import 'ace-builds/src-noconflict/theme-github.js';
import 'ace-builds/src-noconflict/theme-tomorrow_night.js';
import Sk from 'skulpt';

import { pythonToolbox } from './python-blocks';
import { TurtlePreview, type TurtlePreviewHandle } from './TurtlePreview';

interface PythonContent {
  activeMode: 'blocks' | 'code';
  sourceCode: string;
  workspace: Record<string, unknown>;
}

interface SkRuntime {
  TurtleGraphics?: {
    stop?: () => void;
  };
  builtinFiles?: {
    files?: Record<string, string>;
  };
  configure: (options: Record<string, unknown>) => void;
  execLimit?: number;
  execStart?: Date;
  importMainWithBody: (
    name: string,
    dumpJavaScript: boolean,
    code: string,
    canSuspend: boolean,
  ) => unknown;
  misceval: {
    asyncToPromise: (fn: () => unknown) => Promise<unknown>;
  };
  python3: unknown;
}

const starter: PythonContent = {
  activeMode: 'blocks',
  sourceCode: 'print("Hello Python")',
  workspace: {
    blocks: {
      blocks: [
        {
          id: 'starter-print',
          inputs: {
            TEXT: {
              shadow: {
                fields: { TEXT: 'Hello Python' },
                type: 'text',
              },
            },
          },
          type: 'text_print',
          x: 30,
          y: 30,
        },
      ],
      languageVersion: 0,
    },
  },
};

export function App() {
  const aceRef = useRef<ReactAce>(null);
  const blockRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg>();
  const generatedRef = useRef(starter.sourceCode);
  const [content, setContent] = useState<PythonContent>(starter);
  const [mode, setMode] = useState<'blocks' | 'code'>('blocks');
  const [projects, setProjects] = useState<
    Array<EditorProject & { local?: boolean }>
  >([]);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectId, setProjectId] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState('HelloPython');
  const [output, setOutput] = useState('');
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [pendingRun, setPendingRun] = useState(false);
  const [workspaceVersion, setWorkspaceVersion] = useState(0);
  const { mode: themeMode } = useTheme();
  const turtleRef = useRef<TurtlePreviewHandle>(null);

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
      setReady(true);
    }
    void initialize();
  }, []);

  useEffect(() => {
    if (!pendingRun || !content.sourceCode) return;
    setPendingRun(false);
    void run();
  }, [pendingRun, content.sourceCode]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    if (
      !blockRef.current ||
      !ready ||
      mode !== 'blocks' ||
      workspaceRef.current
    )
      return;
    const workspace = Blockly.inject(blockRef.current, {
      grid: { colour: '#e2e8f0', length: 3, snap: true, spacing: 20 },
      toolbox: pythonToolbox,
      zoom: { controls: true, startScale: 0.9, wheel: true },
    });
    workspaceRef.current = workspace;
    try {
      Blockly.serialization.workspaces.load(content.workspace, workspace);
    } catch {
      setMessage('积木工作区无法恢复，已使用空白工作区');
    }
    const sync = (event: Blockly.Events.Abstract) => {
      if (event.isUiEvent) return;
      const sourceCode = pythonGenerator.workspaceToCode(workspace);
      const workspaceJson = Blockly.serialization.workspaces.save(workspace);
      generatedRef.current = sourceCode;
      setContent((value) => ({
        ...value,
        activeMode: 'blocks',
        sourceCode,
        workspace: workspaceJson,
      }));
    };
    workspace.addChangeListener(sync);
    return () => {
      workspace.dispose();
      workspaceRef.current = undefined;
    };
  }, [mode, ready, workspaceVersion]);

  async function refreshProjects() {
    try {
      const [local, account] = await Promise.all([
        listLocalProjects('python'),
        listAccountProjects('python').catch(() => []),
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
    const next = project.content as unknown as PythonContent;
    setProjectsOpen(false);
    setContent({ ...starter, ...next });
    setProjectId(project.id);
    setRevision(project.revision);
    setName(project.name);
    setMode(next.activeMode === 'code' ? 'code' : 'blocks');
    setPreviewMode(runAfter);
    setPendingRun(runAfter);
    generatedRef.current = next.sourceCode ?? '';
    setWorkspaceVersion((value) => value + 1);
  }

  function newProject() {
    setContent(starter);
    setProjectId(undefined);
    setRevision(0);
    setName('HelloPython');
    setMode('blocks');
    setOutput('');
    setPreviewMode(false);
    setWorkspaceVersion((value) => value + 1);
  }

  function changeMode(nextMode: 'blocks' | 'code') {
    if (nextMode === mode) return;
    if (nextMode === 'code') {
      const code = workspaceRef.current
        ? pythonGenerator.workspaceToCode(workspaceRef.current)
        : content.sourceCode;
      generatedRef.current = code;
      setContent((value) => ({
        ...value,
        activeMode: 'code',
        sourceCode: code,
      }));
      setMode('code');
      return;
    }
    if (content.sourceCode.trim() !== generatedRef.current.trim()) {
      window.alert(
        '暂不支持代码转积木。当前代码已保留，请新建积木项目后再进行积木编辑。',
      );
      return;
    }
    setContent((value) => ({ ...value, activeMode: 'blocks' }));
    setMode('blocks');
  }

  function normalizeImportedContent(
    input: Record<string, unknown>,
  ): PythonContent {
    if (
      input.activeMode !== undefined &&
      input.activeMode !== 'blocks' &&
      input.activeMode !== 'code'
    ) {
      throw new Error('Python 项目的编辑模式无效');
    }
    if (
      input.sourceCode !== undefined &&
      typeof input.sourceCode !== 'string'
    ) {
      throw new Error('Python 项目缺少有效的代码内容');
    }
    if (
      input.workspace !== undefined &&
      (typeof input.workspace !== 'object' ||
        input.workspace === null ||
        Array.isArray(input.workspace))
    ) {
      throw new Error('Python 项目的积木工作区格式无效');
    }
    return {
      activeMode: input.activeMode === 'code' ? 'code' : 'blocks',
      sourceCode:
        typeof input.sourceCode === 'string'
          ? input.sourceCode
          : starter.sourceCode,
      workspace:
        (input.workspace as Record<string, unknown> | undefined) ??
        starter.workspace,
    };
  }

  async function loadLocalFile(file: File) {
    try {
      const imported = await readProjectFile(file, 'python');
      const next = normalizeImportedContent(imported.content);
      setContent(next);
      setProjectId(undefined);
      setRevision(0);
      setName(imported.name);
      setMode(next.activeMode);
      generatedRef.current = next.sourceCode;
      setOutput('');
      setWorkspaceVersion((value) => value + 1);
      setMessage(
        imported.source === 'source-file'
          ? '已从 Python 源码文件加载，保存后将创建新项目'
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
        kind: 'python',
        name,
      });
      setMessage(`已导出 ${fileName}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '项目文件导出失败');
    }
  }

  async function persist() {
    const savesToAccount = Boolean(getEditorToken());
    try {
      const project = await saveProject({
        content: content as unknown as Record<string, unknown>,
        id: projectId,
        kind: 'python',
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
    if (running) return;
    setOutput('');
    setRunning(true);
    turtleRef.current?.prepare();
    const lines: string[] = [];
    const runtime = Sk as unknown as SkRuntime;
    try {
      runtime.execLimit = 10_000;
      runtime.execStart = new Date();
      runtime.TurtleGraphics?.stop?.();
      runtime.configure({
        __future__: runtime.python3,
        inputfun: (promptText?: string) =>
          window.prompt(promptText || '请输入内容') ?? '',
        inputfunTakesPrompt: true,
        output: (text: string) => {
          lines.push(text);
          setOutput(lines.join(''));
        },
        read: (filename: string) => {
          if (runtime.builtinFiles?.files?.[filename] !== undefined) {
            return runtime.builtinFiles.files[filename];
          }
          throw new Error(`找不到 Python 标准库文件：${filename}`);
        },
      });
      await runtime.misceval.asyncToPromise(() =>
        runtime.importMainWithBody('<stdin>', false, content.sourceCode, true),
      );
      setOutput(lines.join(''));
    } catch (error) {
      setOutput(error instanceof Error ? error.message : String(error));
    } finally {
      setRunning(false);
    }
  }

  function clearRun() {
    const runtime = Sk as unknown as SkRuntime;
    runtime.TurtleGraphics?.stop?.();
    turtleRef.current?.reset();
    setOutput('');
  }

  function revealProjects() {
    setProjectsOpen(true);
  }

  function undo() {
    if (mode === 'blocks') workspaceRef.current?.undo(false);
    else aceRef.current?.editor.undo();
  }

  function redo() {
    if (mode === 'blocks') workspaceRef.current?.redo();
    else aceRef.current?.editor.redo();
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
              onSave={persist}
            />
            <EditorEditMenu onRedo={redo} onUndo={undo} />
          </>
        }
        notice={message}
        onOpenProjects={revealProjects}
        onSave={persist}
        saveDisabled={previewMode}
        saveTitle={accountConnected ? '保存到在线账号' : '保存到当前浏览器'}
        headerActions={
          <SegmentedControl
            className="stem-editor-mode-switch"
            onChange={changeMode}
            options={[
              { label: '积木', value: 'blocks' },
              { label: '代码', value: 'code' },
            ]}
            value={mode}
          />
        }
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
                    <Play size={14} /> {running ? '运行中…' : '运行'}
                  </EditorButton>
                  <EditorButton
                    aria-label="清除运行结果"
                    onClick={clearRun}
                    tone="ghost"
                    type="button"
                  >
                    <Trash2 size={14} />
                  </EditorButton>
                </div>
              }
              className="python-console-panel"
              icon={<Braces size={14} />}
              title="运行输出"
            >
              <pre className="stem-console-output">
                {output || '点击运行查看结果'}
              </pre>
            </EditorSidebarPanel>
            <TurtlePreview ref={turtleRef} />
          </>
        }
        status={
          accountConnected ? '账号已连接' : '游客模式 · 项目保存在当前浏览器'
        }
        title="Python 双模式编辑器"
        titleControl={
          <input
            aria-label="项目名称"
            className="stem-editor-name-input"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        }
      >
        <div className="python-editor-canvas">
          <div className={mode === 'blocks' ? 'h-full' : 'hidden'}>
            <div className="h-full" ref={blockRef} />
          </div>
          {mode === 'code' && (
            <AceEditor
              fontSize={14}
              height="100%"
              mode="python"
              onChange={(sourceCode) =>
                setContent((value) => ({
                  ...value,
                  activeMode: 'code',
                  sourceCode,
                }))
              }
              setOptions={{ showPrintMargin: false, useWorker: false }}
              theme={themeMode === 'dark' ? 'tomorrow_night' : 'github'}
              value={content.sourceCode}
              width="100%"
              ref={aceRef}
            />
          )}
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
