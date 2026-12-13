import sanitizeHtml from 'sanitize-html';

export const COURSEWARE_DETAIL_SCHEME = 'courseware-file://';

const signedFilePattern =
  /\/api\/v1\/courseware-files\/([a-z0-9_-]+)\?token=[^"'\\\s>]*/gi;
const placeholderPattern = /courseware-file:\/\/([a-z0-9_-]+)/gi;
const colorPattern = [
  /^#[0-9a-f]{3,8}$/i,
  /^rgba?\([\d\s.,%]+\)$/i,
  /^[a-z]+$/i,
];
const sizePattern = [/^\d+(?:\.\d+)?(?:em|px|rem|%)$/i];

const sanitizeOptions: sanitizeHtml.IOptions = {
  allowedAttributes: {
    '*': ['style'],
    a: ['href', 'rel', 'target', 'title'],
    col: ['span', 'style', 'width'],
    div: ['style'],
    img: ['alt', 'height', 'src', 'title', 'width'],
    p: ['style'],
    span: ['style'],
    table: ['style'],
    td: ['colspan', 'rowspan', 'style'],
    th: ['colspan', 'rowspan', 'style'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https', 'courseware-file'],
  },
  allowedStyles: {
    '*': {
      'background-color': colorPattern,
      color: colorPattern,
      'font-size': sizePattern,
      'min-width': sizePattern,
      'text-align': [/^(?:center|justify|left|right)$/i],
      width: sizePattern,
    },
  },
  allowedTags: [
    'a',
    'b',
    'blockquote',
    'br',
    'code',
    'col',
    'colgroup',
    'div',
    'em',
    'h1',
    'h2',
    'h3',
    'h4',
    'hr',
    'i',
    'img',
    'li',
    'ol',
    'p',
    'pre',
    's',
    'span',
    'strong',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'tr',
    'u',
    'ul',
  ],
  nonTextTags: ['option', 'script', 'style', 'textarea'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', {
      rel: 'noopener noreferrer',
    }),
  },
};

export function normalizeCoursewareDetailHtml(html: string) {
  const withPlaceholders = (html || '').replace(
    signedFilePattern,
    (_url, fileId: string) => `${COURSEWARE_DETAIL_SCHEME}${fileId}`,
  );
  return sanitizeHtml(withPlaceholders, sanitizeOptions);
}

export function coursewareDetailFileIds(html: string) {
  const ids = new Set<string>();
  for (const pattern of [placeholderPattern, signedFilePattern]) {
    pattern.lastIndex = 0;
    for (const match of html.matchAll(pattern)) ids.add(match[1]);
  }
  return [...ids];
}

export function materializeCoursewareDetailHtml(
  html: string,
  fileUrls: ReadonlyMap<string, string>,
) {
  return (html || '').replace(
    placeholderPattern,
    (placeholder, fileId: string) => fileUrls.get(fileId) ?? placeholder,
  );
}
