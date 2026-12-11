import { describe, expect, it } from 'vitest';

import {
  parseProjectFile,
  projectFileName,
  serializeProjectFile,
} from './project-files';

describe('project files', () => {
  it('round-trips a complete Python project', () => {
    const content = {
      activeMode: 'blocks',
      sourceCode: 'print("hello")',
      workspace: {
        blocks: {
          blocks: [{ type: 'text_print' }],
          languageVersion: 0,
        },
      },
    };

    const imported = parseProjectFile(
      serializeProjectFile({ content, kind: 'python', name: '课程练习' }),
      'python',
      '课程练习.stem86-python.json',
    );

    expect(imported).toEqual({
      content,
      kind: 'python',
      name: '课程练习',
      source: 'project-file',
    });
  });

  it('round-trips C++ source and run configuration', () => {
    const content = {
      code: 'int main() { return 0; }',
      compilerArgs: '-O2 -std=c++17',
      executionArgs: '--demo',
      stdin: '42\n',
    };

    const imported = parseProjectFile(
      serializeProjectFile({ content, kind: 'cpp', name: 'C++ 示例' }),
      'cpp',
      'C++ 示例.stem86-cpp.json',
    );

    expect(imported.content).toEqual(content);
  });

  it('imports raw Python and C++ source files', () => {
    expect(parseProjectFile('print("raw")', 'python', 'raw.py')).toMatchObject({
      content: {
        activeMode: 'code',
        sourceCode: 'print("raw")',
      },
      name: 'raw',
      source: 'source-file',
    });
    expect(parseProjectFile('int main() {}', 'cpp', 'main.cpp')).toMatchObject({
      content: { code: 'int main() {}' },
      name: 'main',
      source: 'source-file',
    });
  });

  it('rejects a project for the wrong editor', () => {
    const cppFile = serializeProjectFile({
      content: { code: 'int main() {}' },
      kind: 'cpp',
      name: 'C++ 示例',
    });

    expect(() =>
      parseProjectFile(cppFile, 'python', 'C++ 示例.stem86-cpp.json'),
    ).toThrow('当前编辑器只能打开 Python 项目');
  });

  it('rejects malformed, unsupported and incomplete project files', () => {
    expect(() =>
      parseProjectFile('{not-json}', 'python', 'broken.json'),
    ).toThrow('不是有效的 JSON');
    expect(() =>
      parseProjectFile(
        JSON.stringify({
          content: {},
          format: 'stem86-project',
          kind: 'python',
          name: '未来项目',
          version: 2,
        }),
        'python',
        'future.json',
      ),
    ).toThrow('不支持的项目文件版本');
    expect(() =>
      parseProjectFile(
        JSON.stringify({
          format: 'stem86-project',
          kind: 'python',
          name: '缺少内容',
          version: 1,
        }),
        'python',
        'missing.json',
      ),
    ).toThrow('缺少有效的项目内容');
  });

  it('creates a safe download filename', () => {
    expect(projectFileName({ kind: 'cpp', name: '  ../课程/示例?. ' })).toBe(
      '_课程_示例_.stem86-cpp.json',
    );
  });
});
