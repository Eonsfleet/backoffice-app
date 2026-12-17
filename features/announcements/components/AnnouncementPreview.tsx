'use client'

import { useState } from 'react'
import { ExternalLink, Megaphone, Monitor, Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { excerpt, PLACEMENT_LABEL, TYPE_LABEL } from '../lib'
import { sanitizeHtml } from '../sanitize'
import type { AnnouncementInput, Placement } from '../types'
import { PROSE } from './RichTextEditor'

type View = 'desktop' | 'mobile'
const ctaHref = (cta: AnnouncementInput['cta']) => !cta ? null : cta.destination.kind === 'page' ? cta.destination.url : cta.destination.kind === 'external' ? cta.destination.url : null

export function AnnouncementPreview({ draft, mediaUrl }: { draft: Partial<AnnouncementInput>; mediaUrl?: string | null }) {
  const [view, setView] = useState<View>('desktop')
  const [surface, setSurface] = useState<'detail' | Placement>('detail')
  const mobile = view === 'mobile'
  const cta = draft.cta && draft.cta.destination.kind !== 'none' ? draft.cta : null
  const external = cta?.destination.kind === 'external'
  const title = draft.title?.trim() || 'Announcement title'
  const summary = draft.summary?.trim() || excerpt(draft.body, 120) || 'A short summary appears here.'
  const live = draft.placements?.map(p => p.placement) ?? []

  const button = cta && <span className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground" title={ctaHref(cta) ?? 'Link will be set when the page is saved'}>
    {cta.label || 'Learn More'}{external && <ExternalLink className="h-3.5 w-3.5" aria-label="Opens an external site" />}</span>

  return <section aria-label="Preview" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">Preview</h2>
      <div className="inline-flex rounded-md border p-0.5" role="group" aria-label="Preview device">
        {([['desktop', Monitor], ['mobile', Smartphone]] as const).map(([v, Icon]) =>
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium capitalize', view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}><Icon className="h-3.5 w-3.5" />{v}</button>)}
      </div>
    </div>
    <label className="block text-xs"><span className="mb-1 block font-medium">Showing as</span>
      <select value={surface} onChange={e => setSurface(e.target.value as typeof surface)} className="h-8 w-full rounded-md border bg-background px-2 text-sm">
        <option value="detail">Detail view</option>
        {live.map(p => <option key={p} value={p}>{PLACEMENT_LABEL[p]}</option>)}
      </select></label>

    <div className={cn('mx-auto overflow-hidden rounded-xl border bg-card shadow-sm transition-all', mobile ? 'w-[300px]' : 'w-full')}>
      {surface === 'announcement_strip'
        ? <div className="flex items-center gap-2 bg-primary px-3 py-2 text-xs text-primary-foreground"><Megaphone className="h-3.5 w-3.5 shrink-0" /><span className="truncate font-medium">{title}</span>{cta && <span className="ml-auto shrink-0 underline">{cta.label}</span>}</div>
        : surface === 'hero_banner'
          ? <div className={cn('flex flex-col justify-end bg-gradient-to-br from-primary/90 to-primary/60 p-5 text-primary-foreground', mobile ? 'min-h-48' : 'min-h-56')} style={mediaUrl ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url(${mediaUrl})`, backgroundSize: 'cover' } : undefined}>
            <h3 className={cn('font-semibold', mobile ? 'text-xl' : 'text-3xl')}>{title}</h3><p className="mt-1 text-sm opacity-90">{summary}</p>{button}</div>
          : surface === 'promo_cards'
            ? <div className="p-4"><span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{draft.type ? TYPE_LABEL[draft.type] : 'Promotion'}</span><h3 className="mt-1 font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{summary}</p>{button}</div>
            : <article className="p-4">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{draft.type ? TYPE_LABEL[draft.type] : 'Announcement'}</span>
              <h3 className={cn('mt-1 font-semibold', mobile ? 'text-lg' : 'text-2xl')}>{title}</h3>
              <div className={PROSE} dangerouslySetInnerHTML={{ __html: sanitizeHtml(draft.body) || '<p>The main message appears here.</p>' }} />
              {button}</article>}
    </div>
  </section>
}
