import { describe, expect, it } from 'vitest'
import { sanitizeHtml } from '@/features/announcements/sanitize'

describe('sanitizeHtml', () => {
  it('keeps the formatting the editor supports', () => {
    const html = '<h2>T</h2><h3>S</h3><p>a <strong>b</strong> <em>c</em><br>d</p><ul><li>x</li></ul><ol><li>y</li></ol><blockquote>q</blockquote>'
    expect(sanitizeHtml(html)).toBe(html)
  })
  it('removes scripts, event handlers, iframes and images', () => {
    const out = sanitizeHtml('<p onclick="x()">hi<script>alert(1)</script><img src=x onerror=alert(1)></p><iframe src="https://e.example"></iframe>')
    expect(out).toBe('<p>hi</p>')
  })
  it('drops unsafe link protocols but keeps safe ones', () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).not.toContain('href')
    expect(sanitizeHtml('<a href="data:text/html,x">x</a>')).not.toContain('href')
    expect(sanitizeHtml('<a href="//evil.example">x</a>')).not.toContain('href')
    expect(sanitizeHtml('<a href="/holiday-offer">x</a>')).toContain('href="/holiday-offer"')
    expect(sanitizeHtml('<a href="mailto:a@b.co">x</a>')).toContain('mailto:a@b.co')
  })
  it('opens external links safely', () => {
    const out = sanitizeHtml('<a href="https://ok.example" target="_self">x</a>')
    expect(out).toContain('target="_blank"')
    expect(out).toContain('rel="noopener noreferrer nofollow"')
  })
  it('strips style and data attributes', () => {
    expect(sanitizeHtml('<p style="x" data-a="1" class="c">x</p>')).toBe('<p>x</p>')
  })
  it('handles empty input', () => { expect(sanitizeHtml(null)).toBe(''); expect(sanitizeHtml('')).toBe('') })
})
