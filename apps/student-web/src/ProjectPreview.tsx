import type { ProjectSummary } from '@stem86/platform-shared';

import { api } from '@stem86/platform-shared';
import {
  AlertCircle,
  LoaderCircle,
  Play,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Sk from 'skulpt';

interface PythonContent {
  activeMode?: 'blocks' | 'code';
  sourceCode?: string;
  workspace?: Record<string, unknown>;
}

interface CppContent {
  code?: string;
  compilerArgs?: string;
  executionArgs?: string;
  stdin?: string;
}

interface CppRunResult {
  compile?: string;
  status: string;
  stderr?: string;
  stdout?: string;
}

interface SkRuntime {
  TurtleGraphics?: {
    height?: number;
    reset?: () => void;
    stop?: () => void;
    target?: HTMLElement | string;
    width?: number;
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

function decodeBase64(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function OutputPanel({
  error,
  loading,
  output,
}: {
  error: string;
  loading: boolean;
  output: string;
}) {
  return (
    <div className="preview-output-panel">
      <div className="preview-output-title">
        <span>运行结果</span>
        {loading && <LoaderCircle className="spin" size={15} />}
      </div>
      {error ? (
        <div className="preview-error">
          <AlertCircle size={16} />
          <pre>{error}</pre>
        </div>
      ) : (
        <pre className="preview-console">
          {loading ? '正在运行…' : output || '程序没有输出'}
        </pre>
      )}
    </div>
  );
}

function PythonPreview({ project }: { project: ProjectSummary }) {
  const content = project.content as PythonContent;
  const sourceCode = content.sourceCode ?? '';
  const turtleRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');

  async function run() {
    setError('');
    setLoading(true);
    setOutput('');
    const runtime = Sk as unknown as SkRuntime;
    const turtleTarget = turtleRef.current;
    if (turtleTarget) {
      runtime.TurtleGraphics?.stop?.();
      runtime.TurtleGraphics?.reset?.();
      turtleTarget.replaceChildren();
      runtime.TurtleGraphics = {
        ...runtime.TurtleGraphics,
        height: Math.max(240, turtleTarget.clientHeight),
        target: turtleTarget,
        width: Math.max(320, turtleTarget.clientWidth),
      };
    }
    const lines: string[] = [];
    try {
      runtime.execLimit = 10_000;
      runtime.execStart = new Date();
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
          const source = runtime.builtinFiles?.files?.[filename];
          if (source !== undefined) return source;
          throw new Error(`找不到 Python 标准库文件：${filename}`);
        },
      });
      await runtime.misceval.asyncToPromise(() =>
        runtime.importMainWithBody('<stdin>', false, sourceCode, true),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void run();
  }, [project.id]);

  return (
    <div className="code-preview-layout">
      <div className="preview-code-panel">
        <div className="preview-output-title">只读源码</div>
        <pre>{sourceCode || '项目中没有可显示的源码'}</pre>
      </div>
      <div className="preview-runtime-column">
        <OutputPanel error={error} loading={loading} output={output} />
        <div className="preview-turtle">
          <div className="preview-output-title">绘图结果</div>
          <div className="preview-turtle-canvas" ref={turtleRef} />
        </div>
        <button className="preview-run-button" disabled={loading} onClick={run} type="button">
          <RotateCcw size={15} /> 重新运行
        </button>
      </div>
    </div>
  );
}

function CppPreview({ project }: { project: ProjectSummary }) {
  const content = project.content as CppContent;
  const code = content.code ?? '';
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CppRunResult | null>(null);

  async function run() {
    setError('');
    setLoading(true);
    setResult(null);
    try {
      setResult(
        await api<CppRunResult>('/judge/run', {
          body: JSON.stringify({
            code,
            compilerArgs: content.compilerArgs ?? '',
            executionArgs: content.executionArgs ?? '',
            language: 'cpp',
            stdin: content.stdin ?? '',
          }),
          method: 'POST',
        }),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '编译运行失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void run();
  }, [project.id]);

  const output = result
    ? [result.status, result.compile, result.stdout, result.stderr]
        .filter(Boolean)
        .join('\n')
    : '';

  return (
    <div className="code-preview-layout">
      <div className="preview-code-panel">
        <div className="preview-output-title">只读代码</div>
        <pre>{code || '项目中没有可显示的代码'}</pre>
      </div>
      <div className="preview-runtime-column">
        <OutputPanel error={error} loading={loading} output={output} />
        <button className="preview-run-button" disabled={loading} onClick={run} type="button">
          <RotateCcw size={15} /> 重新编译运行
        </button>
      </div>
    </div>
  );
}

function ScratchPreview({ project }: { project: ProjectSummary }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vmRef = useRef<{
    greenFlag?: () => void;
    quit?: () => void;
    stopAll?: () => void;
  } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let disposed = false;
    let renderer: { dispose?: () => void } | null = null;

    async function load() {
      setError('');
      setLoading(true);
      try {
        const [{ default: VirtualMachine }, { default: RenderWebGL }, storageModule] =
          await Promise.all([
            import('@scratch/scratch-vm'),
            import('@scratch/scratch-render'),
            import('@scratch/scratch-storage'),
          ]);
        if (disposed || !canvasRef.current) return;
        const storage = new (storageModule as any).ScratchStorage();
        const vm: any = new (VirtualMachine as any)();
        renderer = new (RenderWebGL as any)(canvasRef.current);
        vm.attachRenderer(renderer);
        vm.attachStorage(storage);
        const base64 = project.content.sb3Base64;
        if (typeof base64 !== 'string') throw new Error('作品文件格式无效');
        await vm.loadProject(decodeBase64(base64));
        if (disposed) return;
        vmRef.current = vm;
        vm.start();
        vm.greenFlag?.();
        setLoading(false);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : '作品载入失败');
        setLoading(false);
      }
    }

    void load();
    return () => {
      disposed = true;
      vmRef.current?.stopAll?.();
      vmRef.current?.quit?.();
      renderer?.dispose?.();
      vmRef.current = null;
    };
  }, [project.id, reloadKey]);

  return (
    <div className="scratch-preview-layout">
      <div className="scratch-preview-stage">
        <canvas height={720} ref={canvasRef} width={960} />
        {loading && (
          <div className="scratch-preview-status">
            <LoaderCircle className="spin" size={18} /> 正在载入作品…
          </div>
        )}
        {error && (
          <div className="scratch-preview-status preview-error">
            <AlertCircle size={17} /> {error}
          </div>
        )}
      </div>
      <div className="scratch-preview-controls">
        <button
          disabled={loading || Boolean(error)}
          onClick={() => vmRef.current?.greenFlag?.()}
          type="button"
        >
          <Play size={15} /> 重新运行
        </button>
        <button onClick={() => vmRef.current?.stopAll?.()} type="button">
          <Square size={14} /> 停止
        </button>
        <button onClick={() => setReloadKey((value) => value + 1)} type="button">
          <RotateCcw size={15} /> 重新载入
        </button>
      </div>
    </div>
  );
}

export function ProjectPreviewDialog({
  onClose,
  project,
}: {
  onClose: () => void;
  project: null | ProjectSummary;
}) {
  useEffect(() => {
    if (!project) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, project]);

  if (!project) return null;

  return (
    <div
      className="project-preview-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
      role="presentation"
    >
      <section
        aria-label={`${project.name} 只读预览`}
        aria-modal="true"
        className="project-preview-dialog is-expanded"
        role="dialog"
      >
        <header>
          <div>
            <span>只读预览</span>
            <h2>{project.name}</h2>
            <small>{project.kind.toUpperCase()} · 修订 {project.revision}</small>
          </div>
          <div className="project-preview-actions">
            <button aria-label="关闭预览" onClick={onClose} type="button">
              <X size={19} />
            </button>
          </div>
        </header>
        <div className="project-preview-body">
          {project.kind === 'scratch' && <ScratchPreview project={project} />}
          {project.kind === 'python' && <PythonPreview project={project} />}
          {project.kind === 'cpp' && <CppPreview project={project} />}
        </div>
      </section>
    </div>
  );
}
