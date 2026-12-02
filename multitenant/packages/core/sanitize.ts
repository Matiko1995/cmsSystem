import sanitizeHtml from 'sanitize-html'

export function cleanHtml(value: string) {
  return sanitizeHtml(value, {
    allowedTags: ['p', 'br', 'strong', 'em', 's', 'u', 'span', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'code', 'pre', 'hr'],
    allowedAttributes: { a: ['href', 'title', 'rel'], img: ['src', 'alt', 'title'], th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan'], ol: ['start'], p: ['style'], h1: ['style'], h2: ['style'], h3: ['style'], h4: ['style'], span: ['style'] },
    allowedStyles: { '*': { 'text-align': [/^(left|center|right|justify)$/], color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/], 'font-size': [/^(12|14|16|18|20|24|32)px$/] } },
    allowedSchemes: ['https', 'http', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }), img: (tagName, attributes) => ({ tagName, attribs: { ...attributes, src: (attributes.src || '').toLowerCase() } }) },
    exclusiveFilter: frame => frame.tag === 'img' && !/^\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(frame.attribs.src || ''),
  })
}

export function richTextMediaIds(...bodies: string[]) {
  return [...new Set(bodies.flatMap(body => Array.from(body.matchAll(/<img\b[^>]*\bsrc="\/api\/media\/([0-9a-f-]{36})"/g), match => match[1])))].sort()
}
