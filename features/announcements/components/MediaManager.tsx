'use client'

import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ImageIcon, Loader2, Trash2, Upload, Video } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/connectivity'
import { deleteMedia, listMedia, mediaPreviewUrl, uploadMedia } from '../api'
import { formatBytes, MEDIA_LIMITS, validateMediaFile, VARIANT_LABEL } from '../lib'
import { MEDIA_VARIANTS, type MediaItem, type MediaVariant } from '../types'

const ACCEPT = [...MEDIA_LIMITS.image.types, ...MEDIA_LIMITS.video.types].join(',')
const mediaKey = (base: string) => ['announcement-media', base]

/** Signed preview URLs are short-lived, so refresh them well before they lapse. */
function usePreviewUrl(base: string, id: string) {
  return useQuery({ queryKey: ['announcement-media-preview', base, id], queryFn: () => mediaPreviewUrl(base, id), staleTime: 4 * 60_000, gcTime: 5 * 60_000, retry: 1 })
}

/** First available preview URL for a variant, for the live preview. */
export function useVariantPreview(base: string | null, variant: MediaVariant) {
  const list = useQuery({ queryKey: mediaKey(base ?? ''), queryFn: () => listMedia(base!), enabled: !!base, staleTime: 15_000 })
  const item = list.data?.find(m => m.variant === variant && m.kind === 'image')
  const url = useQuery({ queryKey: ['announcement-media-preview', base, item?.id], queryFn: () => mediaPreviewUrl(base!, item!.id), enabled: !!base && !!item, staleTime: 4 * 60_000 })
  return url.data ?? null
}

function Thumb({ base, item }: { base: string; item: MediaItem }) {
  const { data: url, isError, isLoading } = usePreviewUrl(base, item.id)
  const box = 'flex h-28 w-full items-center justify-center overflow-hidden rounded-md bg-muted text-xs text-muted-foreground'
  if (isLoading) return <div className={`${box} animate-pulse`} />
  if (isError || !url) return <div className={box}>Preview unavailable</div>
  return item.kind === 'video'
    ? <video src={url} controls preload="metadata" className="h-28 w-full rounded-md bg-black object-contain"><track kind="captions" /></video>
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={url} alt={item.alt_text ?? ''} className="h-28 w-full rounded-md object-contain bg-muted" />
}

interface Props { base: string; label?: string; onChange?: () => void }

export function MediaManager({ base, label = 'Media', onChange }: Props) {
  const client = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [variant, setVariant] = useState<MediaVariant>('desktop')
  const [alt, setAlt] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [removing, setRemoving] = useState<MediaItem | null>(null)

  const list = useQuery({ queryKey: mediaKey(base), queryFn: () => listMedia(base), staleTime: 15_000 })
  const refresh = () => { void client.invalidateQueries({ queryKey: mediaKey(base) }); onChange?.() }

  const isVideo = !!file && (MEDIA_LIMITS.video.types as readonly string[]).includes(file.type)
  const needsAlt = !!file && !isVideo && variant !== 'poster'

  const upload = useMutation({
    mutationFn: () => uploadMedia(base, { file: file!, variant, alt_text: needsAlt ? alt : undefined }, setProgress),
    onSuccess: () => { toast.success('Uploaded'); setFile(null); setAlt(''); setProgress(0); if (fileRef.current) fileRef.current.value = ''; refresh() },
    onError: e => { setProgress(0); setError(apiErrorMessage(e, 'The upload failed. Try again.')) },
  })

  function pick(f: File | null) {
    setFile(f); setError('')
    if (f && (MEDIA_LIMITS.video.types as readonly string[]).includes(f.type)) setVariant('inline')
    else if (variant === 'inline' && f) setVariant('desktop')
  }
  function submit() {
    if (!file) return setError('Choose a file first.')
    const problem = validateMediaFile(file, variant, alt)
    if (problem) return setError(problem)
    setError(''); upload.mutate()
  }

  const items = list.data ?? []
  return <div className="space-y-3">
    {list.isLoading ? <div className="h-28 animate-pulse rounded-md bg-muted" />
      : list.isError ? <p role="alert" className="text-sm text-status-error">Could not load {label.toLowerCase()}. <button className="underline" onClick={() => void list.refetch()}>Retry</button></p>
        : items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing uploaded yet.</p>
          : <ul aria-label={label} className="grid gap-3 sm:grid-cols-2">
            {items.map(m => <li key={m.id} className="space-y-2 rounded-lg border p-2">
              <Thumb base={base} item={m} />
              <div className="flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="flex items-center gap-1 font-medium">{m.kind === 'video' ? <Video className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}{m.variant ? VARIANT_LABEL[m.variant] : 'Media'}</p>
                  {m.alt_text && <p className="truncate text-muted-foreground" title={m.alt_text}>Alt: {m.alt_text}</p>}
                  <p className="truncate text-muted-foreground">{[m.filename, formatBytes(m.size_bytes)].filter(Boolean).join(' · ')}</p>
                </div>
                <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${m.variant ?? 'media'} ${m.kind ?? 'file'}`} onClick={() => setRemoving(m)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </li>)}
          </ul>}

    <fieldset className="space-y-3 rounded-lg border bg-muted/20 p-3" disabled={upload.isPending}>
      <legend className="px-1 text-xs font-medium">Add {label.toLowerCase()}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor={`file-${base}`} className="mb-1.5 block text-xs font-medium">File</label>
          <Input id={`file-${base}`} ref={fileRef} type="file" accept={ACCEPT} onChange={e => pick(e.target.files?.[0] ?? null)} className="h-auto py-1.5" />
          <p className="mt-1 text-xs text-muted-foreground">{MEDIA_LIMITS.image.label}. {MEDIA_LIMITS.video.label}.</p></div>
        <div><label htmlFor={`variant-${base}`} className="mb-1.5 block text-xs font-medium">Use as</label>
          <select id={`variant-${base}`} value={variant} onChange={e => setVariant(e.target.value as MediaVariant)} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
            {MEDIA_VARIANTS.map(v => <option key={v} value={v}>{VARIANT_LABEL[v]}</option>)}</select></div>
      </div>
      {needsAlt && <div><label htmlFor={`alt-${base}`} className="mb-1.5 block text-xs font-medium">Alternative text</label>
        <Input id={`alt-${base}`} value={alt} maxLength={250} onChange={e => setAlt(e.target.value)} placeholder="Describe the image for readers who cannot see it" /></div>}
      {upload.isPending && <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress" className="h-1.5 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>}
      {error && <p role="alert" className="text-xs text-status-error">{error}</p>}
      <Button type="button" size="sm" onClick={submit}>{upload.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Upload</Button>
    </fieldset>

    <ConfirmDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null) }} title="Remove this file?"
      description="It is deleted from storage and disappears from the announcement. To replace it, upload a new one." confirmLabel="Remove"
      onConfirm={async () => { try { await deleteMedia(base, removing!.id); toast.success('Removed'); refresh() } catch (e) { toast.error(apiErrorMessage(e, 'Could not remove the file.')); throw e } }} />
  </div>
}
