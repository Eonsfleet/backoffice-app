import DOMPurify from 'dompurify'

/**
 * Rich-text allowlist for announcements and pages (spec 4.2): headings, bold/italic,
 * lists, paragraphs/line breaks, links and block quotes. Everything else is removed.
 * The backend must sanitise too; this is defence in depth for what we render.
 */
const ALLOWED_TAGS = ['h2', 'h3', 'p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'blockquote']
const ALLOWED_ATTR = ['href', 'target', 'rel']
// http(s), mailto, tel, in-page anchors and same-site paths only. No javascript:, data:, //host.
const SAFE_HREF = /^(?:https?:|mailto:|tel:|#|\/(?!\/))/i

let hooked = false
function ensureHooks() {
  if (hooked) return
  hooked = true
  DOMPurify.addHook('afterSanitizeAttributes', node => {
    if (node.tagName !== 'A') return
    const href = node.getAttribute('href')
    if (href && !SAFE_HREF.test(href.trim())) node.removeAttribute('href')
    if (/^https?:/i.test(href ?? '')) {
      node.setAttribute('target', '_blank')
      node.setAttribute('rel', 'noopener noreferrer nofollow')
    } else {
      node.removeAttribute('target')
      node.removeAttribute('rel')
    }
  })
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return ''
  // No DOM (server render): fall back to plain escaped text rather than trusting the markup.
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return escapeHtml(html.replace(/<[^>]*>/g, ' '))
  ensureHooks()
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false, ALLOWED_URI_REGEXP: SAFE_HREF })
}
