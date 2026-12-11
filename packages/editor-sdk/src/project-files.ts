export type ProjectFileKind = 'cpp' | 'python';

export interface StemProjectFileV1 {
  content: Record<string, unknown>;
  format: 'stem86-project';
  kind: ProjectFileKind;
  name: string;
  version: 1;
}

export interface ProjectFileInput {
  content: Record<string, unknown>;
  kind: ProjectFileKind;
  name: string;
}

export interface ImportedProjectFile {
  content: Record<string, unknown>;
  kind: ProjectFileKind;
  name: string;
  source: 'project-file' | 'source-file';
}

const PROJECT_FILE_FORMAT = 'stem86-project';
const PROJECT_FILE_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function kindLabel(kind: ProjectFileKind) {
  return kind === 'python' ? 'Python' : 'C++';
}

function baseNameFromFile(fileName: string) {
  return fileName
    .replace(/\.stem86-(?:python|cpp)\.json$/i, '')
    .replace(/\.(?:py|cpp)$/i, '')
    .trim();
}

function normalizeProjectName(name: unknown, fileName: string) {
  const value = typeof name === 'string' ? name.trim() : '';
  return value || baseNameFromFile(fileName) || '未命名项目';
}

function mismatchError(
  expectedKind: ProjectFileKind,
  actualKind: ProjectFileKind,
) {
  return new Error(
    `选择的项目类型为 ${kindLabel(actualKind)}，当前编辑器只能打开 ${kindLabel(expectedKind)} 项目`,
  );
}

function sourceFileContent(kind: ProjectFileKind, source: string) {
  if (kind === 'cpp') {
    return {
      code: source,
      compilerArgs: '',
      executionArgs: '',
      stdin: '',
    };
  }
  return {
    activeMode: 'code',
    sourceCode: source,
    workspace: {
      blocks: {
        blocks: [],
        languageVersion: 0,
      },
    },
  };
}

export function createProjectFile(input: ProjectFileInput): StemProjectFileV1 {
  return {
    content: input.content,
    format: PROJECT_FILE_FORMAT,
    kind: input.kind,
    name: input.name.trim() || '未命名项目',
    version: PROJECT_FILE_VERSION,
  };
}

export function serializeProjectFile(input: ProjectFileInput) {
  return `${JSON.stringify(createProjectFile(input), null, 2)}\n`;
}

export function projectFileName(
  input: Pick<ProjectFileInput, 'kind' | 'name'>,
) {
  const safeName =
    input.name
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
      .replace(/^[. ]+|[. ]+$/g, '')
      .slice(0, 80) || '未命名项目';
  return `${safeName}.stem86-${input.kind}.json`;
}

export function parseProjectFile(
  text: string,
  expectedKind: ProjectFileKind,
  fileName: string,
): ImportedProjectFile {
  const lowerName = fileName.toLowerCase();
  const sourceText = text.replace(/^\uFEFF/, '');

  if (lowerName.endsWith('.py')) {
    if (expectedKind !== 'python') throw mismatchError(expectedKind, 'python');
    return {
      content: sourceFileContent('python', sourceText),
      kind: 'python',
      name: normalizeProjectName(undefined, fileName),
      source: 'source-file',
    };
  }

  if (lowerName.endsWith('.cpp')) {
    if (expectedKind !== 'cpp') throw mismatchError(expectedKind, 'cpp');
    return {
      content: sourceFileContent('cpp', sourceText),
      kind: 'cpp',
      name: normalizeProjectName(undefined, fileName),
      source: 'source-file',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(sourceText);
  } catch {
    throw new Error('项目文件不是有效的 JSON，请选择由本平台导出的项目文件');
  }

  if (!isRecord(parsed) || parsed.format !== PROJECT_FILE_FORMAT) {
    throw new Error('项目文件格式不受支持');
  }
  if (parsed.version !== PROJECT_FILE_VERSION) {
    throw new Error(`不支持的项目文件版本：${String(parsed.version)}`);
  }
  if (parsed.kind !== 'python' && parsed.kind !== 'cpp') {
    throw new Error('项目文件未声明有效的编程类型');
  }
  if (parsed.kind !== expectedKind) {
    throw mismatchError(expectedKind, parsed.kind);
  }
  if (!isRecord(parsed.content)) {
    throw new Error('项目文件缺少有效的项目内容');
  }

  return {
    content: parsed.content,
    kind: parsed.kind,
    name: normalizeProjectName(parsed.name, fileName),
    source: 'project-file',
  };
}

export async function readProjectFile(
  file: File,
  expectedKind: ProjectFileKind,
) {
  return parseProjectFile(await file.text(), expectedKind, file.name);
}

export function downloadProjectFile(input: ProjectFileInput) {
  const fileName = projectFileName(input);
  const blob = new Blob([serializeProjectFile(input)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.download = fileName;
  anchor.href = url;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return fileName;
}
