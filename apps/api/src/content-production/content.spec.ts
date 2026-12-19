import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import catalog from '../../prisma/content/catalog.json';
import {
  buildTopicQuestions,
  readTopicDefinition,
} from '../../prisma/content/questions';

const directory = path.resolve(__dirname, '../../prisma/content');
const questions = catalog.questionTopics.flatMap((topic) => ({
  questions: buildTopicQuestions(
    readTopicDefinition({
      editorKind: topic.subject,
      key: topic.key,
      subjectCode: topic.subject,
    }),
  ),
  topic,
}));

describe('production editorial catalog', () => {
  it('contains complete connected learning paths', () => {
    expect(catalog.courses).toHaveLength(16);
    expect(new Set(catalog.courses.map((course) => course.path))).toEqual(
      new Set(['scratch', 'python', 'cpp', 'ai']),
    );
    expect(catalog.courses.flatMap((course) => course.chapters)).toHaveLength(
      80,
    );
    expect(
      catalog.courses.flatMap((course) =>
        course.chapters.flatMap((chapter) => chapter.lessons),
      ),
    ).toHaveLength(160);
    for (const course of catalog.courses) {
      expect(course.goals.length).toBeGreaterThanOrEqual(4);
      expect(course.prerequisites.length).toBeGreaterThanOrEqual(2);
      expect(course.chapters).toHaveLength(5);
      for (const chapter of course.chapters) {
        expect(chapter.project.length).toBeGreaterThanOrEqual(8);
        expect(chapter.lessons).toHaveLength(2);
      }
    }
  });

  it('has balanced, answerable and unique questions', () => {
    expect(catalog.questionTopics).toHaveLength(14);
    expect(questions).toHaveLength(14);
    const all = questions.flatMap((topic) => topic.questions);
    expect(all).toHaveLength(700);
    expect(new Set(all.map((question) => question.key)).size).toBe(700);
    expect(
      new Set(all.map((question) => `${question.title}\n${question.content}`))
        .size,
    ).toBe(700);
    expect(new Set(all.map((question) => question.type))).toEqual(
      new Set(['SINGLE', 'MULTIPLE', 'JUDGE', 'FILL', 'PROGRAMMING']),
    );
    for (const question of all) {
      expect(question.title.trim().length).toBeGreaterThan(1);
      expect(question.explanation.trim().length).toBeGreaterThan(8);
      expect(question.estimatedMinutes).toBeGreaterThan(0);
      expect(question.points).toBeGreaterThan(0);
      if (question.type === 'SINGLE') {
        expect(question.options).toHaveLength(4);
        expect(question.answer).toMatch(/^[A-D]$/);
      } else if (question.type === 'MULTIPLE') {
        const answer = question.answer as string[];
        expect(answer.length).toBeGreaterThanOrEqual(2);
        expect(new Set(answer).size).toBe(answer.length);
        for (const letter of answer) {
          expect(question.options[letter.charCodeAt(0) - 65]).toBeDefined();
        }
      } else if (question.type === 'JUDGE') {
        expect(typeof question.answer).toBe('boolean');
      } else if (question.type === 'FILL') {
        expect(typeof question.answer).toBe('string');
      } else {
        expect(question.answer).toBeNull();
        expect(['scratch', 'python', 'cpp']).toContain(question.editorKind);
      }
    }
  });

  it('contains no demonstration labels or placeholder language', () => {
    const copy = JSON.stringify({ catalog, questions });
    expect(copy).not.toMatch(/演示|示例|占位|测试学校|\bdemo\b/i);
  });
});

describe('production assets', () => {
  const manifest = JSON.parse(
    readFileSync(path.join(directory, 'asset-manifest.json'), 'utf8'),
  ) as {
    assets: Array<{
      mimeType: string;
      path: string;
      sha256: string;
      size: number;
    }>;
  };

  it('provides sixteen visual sets and at least thirty-six real PDFs', () => {
    expect(manifest.assets).toHaveLength(144);
    expect(
      manifest.assets.filter((asset) => asset.mimeType === 'application/pdf'),
    ).toHaveLength(48);
    expect(
      manifest.assets.filter((asset) => asset.mimeType === 'image/png'),
    ).toHaveLength(96);
    expect(
      manifest.assets.filter((asset) => asset.path.includes('/slides/')),
    ).toHaveLength(80);
  });

  it('matches every checksum and complete file signature', () => {
    for (const asset of manifest.assets) {
      const data = readFileSync(path.resolve(directory, asset.path));
      expect(data.length).toBe(asset.size);
      expect(createHash('sha256').update(data).digest('hex')).toBe(
        asset.sha256,
      );
      if (asset.mimeType === 'application/pdf') {
        expect(data.subarray(0, 5).toString()).toBe('%PDF-');
        expect(data.subarray(-1024).includes(Buffer.from('%%EOF'))).toBe(true);
        expect(data.includes(Buffer.from('NotoSansSC-Regular'))).toBe(true);
        expect(data.includes(Buffer.from('NotoSansSC-Bold'))).toBe(true);
      } else {
        expect([...data.subarray(0, 8)]).toEqual([
          137, 80, 78, 71, 13, 10, 26, 10,
        ]);
      }
    }
  });
});
