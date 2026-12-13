import { describe, expect, it } from 'vitest';

import {
  COURSEWARE_DETAIL_SCHEME,
  coursewareDetailFileIds,
  materializeCoursewareDetailHtml,
  normalizeCoursewareDetailHtml,
} from './courseware-detail-html';

describe('courseware detail html', () => {
  it('turns signed image urls into stable placeholders', () => {
    const html = normalizeCoursewareDetailHtml(
      '<p>详情</p><img src="/api/v1/courseware-files/file_123?token=abc.def" alt="示例">',
    );

    expect(html).toContain(`src="${COURSEWARE_DETAIL_SCHEME}file_123"`);
    expect(coursewareDetailFileIds(html)).toEqual(['file_123']);
  });

  it('materializes placeholders with fresh signed urls', () => {
    const html = `<p>详情</p><img src="${COURSEWARE_DETAIL_SCHEME}file_123">`;
    const result = materializeCoursewareDetailHtml(
      html,
      new Map([
        ['file_123', '/api/v1/courseware-files/file_123?token=fresh-token'],
      ]),
    );

    expect(result).toContain(
      'src="/api/v1/courseware-files/file_123?token=fresh-token"',
    );
  });

  it('keeps supported rich text and removes executable html', () => {
    const html = normalizeCoursewareDetailHtml(
      '<script>alert(1)</script><h2 style="text-align: center">标题</h2>' +
        '<table><tbody><tr><td colspan="2">单元格</td></tr></tbody></table>' +
        '<img src="javascript:alert(2)" onerror="alert(3)">',
    );

    expect(html).toContain('style="text-align:center"');
    expect(html).toContain('<td colspan="2">单元格</td>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('onerror');
  });
});
