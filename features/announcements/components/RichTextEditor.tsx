'use client'

import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Unlink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isSafeLinkHref } from '../lib'
import { sanitizeHtml } from '../sanitize'

interface Props {
  value: string
  onChange: (html: string) => void
  label: string
  placeholder?: string
  invalid?: boolean
  id?: string
}

export const PROSE = 'text-sm leading-relaxed [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_a]:text-primary [&_a]:underline'

export function RichTextEditor({ value, onChange, label, placeholder, invalid, id }: Props) {
  // Last HTML this editor emitted. A `value` equal to it is our own echo, not an outside change.
  const emitted = useRef(value)
  const [link, setLinkState] = useState<{ href: string; text: string; needsText: boolean; hadLink: boolean } | null>(null)
  const [linkError, setLinkError] = useState('')
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true, // keeps the toolbar's pressed states in step with the selection
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: false, protocols: ['http', 'https', 'mailto', 'tel'] },
        underline: false, strike: false, code: false, codeBlock: false, horizontalRule: false,
      }),
      Placeholder.configure({ placeholder: placeholder ?? 'Write the message…' }),
    ],
    content: sanitizeHtml(value),
    editorProps: { attributes: { id: id ?? '', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, class: cn('min-h-40 px-3 py-2 outline-none [&_.is-editor-empty]:before:pointer-events-none [&_.is-editor-empty]:before:float-left [&_.is-editor-empty]:before:h-0 [&_.is-editor-empty]:before:text-muted-foreground [&_.is-editor-empty]:before:content-[attr(data-placeholder)]', PROSE) } },
    onUpdate: ({ editor: e }) => { const html = e.isEmpty ? '' : sanitizeHtml(e.getHTML()); emitted.current = html; onChange(html) },
  })

  // Load content that changed from outside (e.g. a record finishing loading). Never reset on our
  // own echo: while typing, the parent's value lags the editor and resetting would drop keystrokes.
  useEffect(() => {
    if (!editor || value === emitted.current) return
    emitted.current = value
    editor.commands.setContent(sanitizeHtml(value), { emitUpdate: false })
  }, [value, editor])

  if (!editor) return <div className="h-52 animate-pulse rounded-md border bg-muted" />

  function openLinkDialog() {
    const { from, to, empty } = editor!.state.selection
    const hadLink = editor!.isActive('link')
    setLinkError('')
    setLinkState({
      href: (editor!.getAttributes('link').href as string | undefined) ?? 'https://',
      text: empty ? '' : editor!.state.doc.textBetween(from, to, ' '),
      needsText: empty && !hadLink, // nothing selected: ask what the link should say
      hadLink,
    })
  }

  function applyLink(event: React.FormEvent) {
    event.preventDefault()
    if (!link) return
    const href = link.href.trim()
    if (!isSafeLinkHref(href)) return setLinkError('Enter a valid link: https://…, mailto:, tel: or a path starting with /.')
    if (link.needsText && !link.text.trim()) return setLinkError('Enter the text the link should show.')
    const chain = editor!.chain().focus()
    if (link.needsText) chain.insertContent({ type: 'text', text: link.text.trim(), marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.extendMarkRange('link').setLink({ href }).run()
    setLinkState(null)
  }

  function removeLink() {
    editor!.chain().focus().extendMarkRange('link').unsetLink().run()
    setLinkState(null)
  }

  const tools = [
    { label: 'Heading', icon: Heading2, active: editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Subheading', icon: Heading3, active: editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: 'Bold', icon: Bold, active: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    { label: 'Italic', icon: Italic, active: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
    { label: 'Bulleted list', icon: List, active: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Numbered list', icon: ListOrdered, active: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
    { label: 'Block quote', icon: Quote, active: editor.isActive('blockquote'), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: 'Add link', icon: Link2, active: editor.isActive('link'), run: openLinkDialog },
    { label: 'Remove link', icon: Unlink, active: false, disabled: !editor.isActive('link'), run: () => editor.chain().focus().unsetLink().run() },
  ]

  return <div className={cn('rounded-md border bg-background focus-within:ring-[3px] focus-within:ring-ring/50', invalid && 'border-destructive')}>
    <div role="toolbar" aria-label={`${label} formatting`} className="flex flex-wrap gap-0.5 border-b p-1">
      {tools.map(t => <button key={t.label} type="button" title={t.label} aria-label={t.label} aria-pressed={t.active} disabled={t.disabled} onMouseDown={e => e.preventDefault()} onClick={t.run}
        className={cn('inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40', t.active && 'bg-muted text-foreground')}>
        <t.icon className="h-4 w-4" /></button>)}
    </div>
    <EditorContent editor={editor} />
    <Dialog open={!!link} onOpenChange={open => { if (!open) setLinkState(null) }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={applyLink} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{link?.hadLink ? 'Edit link' : 'Add link'}</DialogTitle>
            <DialogDescription>Links to other sites open in a new tab for readers.</DialogDescription>
          </DialogHeader>
          {link?.needsText && <div><label htmlFor="link-text" className="mb-1.5 block text-xs font-medium">Link text</label>
            <Input id="link-text" autoFocus value={link.text} onChange={e => setLinkState({ ...link, text: e.target.value })} /></div>}
          {link && <div><label htmlFor="link-href" className="mb-1.5 block text-xs font-medium">Address</label>
            <Input id="link-href" autoFocus={!link.needsText} inputMode="url" value={link.href} aria-invalid={!!linkError} onChange={e => { setLinkError(''); setLinkState({ ...link, href: e.target.value }) }} />
            {linkError && <p role="alert" className="mt-1 text-xs text-status-error">{linkError}</p>}</div>}
          <DialogFooter className="gap-2 sm:justify-between">
            {link?.hadLink ? <Button type="button" variant="ghost" onClick={removeLink}>Remove link</Button> : <span />}
            <span className="flex gap-2"><Button type="button" variant="outline" onClick={() => setLinkState(null)}>Cancel</Button><Button type="submit">{link?.hadLink ? 'Update' : 'Add link'}</Button></span>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
}
