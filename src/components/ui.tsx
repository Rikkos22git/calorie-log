import { useEffect, useId, useRef, type ReactNode } from 'react'

type IconName = 'today' | 'foods' | 'progress' | 'settings' | 'plus' | 'left' | 'right' | 'close' | 'more' | 'search'

const PATHS: Record<IconName, string> = {
  today: 'M7 3v2M17 3v2M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9 2 2 4-4',
  foods: 'M7 3v8a2 2 0 0 0 2 2v8M11 3v8a2 2 0 0 1-2 2M9 3v6M17 21V3c-2 1-3 4-3 8 0 2 1 3 3 3',
  progress: 'M4 19h16M6 15l4-5 3 3 5-7',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-2.2-1.3L14.4 3h-4l-.4 2.5A7.4 7.4 0 0 0 7.9 6.8l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 2.2 1.3l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z',
  plus: 'M12 5v14M5 12h14',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  close: 'M6 6l12 12M18 6 6 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  search: 'm20 20-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
}

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** A bottom sheet (a centred panel on wide screens). Escape or the backdrop closes it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  // Runs once per sheet: parents pass a new onClose on every render.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', onKey)
    document.body.classList.add('sheet-open')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('sheet-open')
      prev?.focus?.({ preventScroll: true })
    }
  }, [])
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} ref={panel} tabIndex={-1}>
        <header className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>
  )
}

/** Asks before a destructive action. */
export function Confirm({ title, message, action, onConfirm, onCancel }: { title: string; message: string; action: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Sheet
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm}>
            {action}
          </button>
        </>
      }
    >
      <p>{message}</p>
    </Sheet>
  )
}

/** Reads "1,5" and "1.5" alike. Returns null for blank or invalid input. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Shows a stored number in an input without float noise. */
export const numText = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n * 100) / 100))

export function NumberField({
  label,
  value,
  onChange,
  unit,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  unit?: string
  autoFocus?: boolean
}) {
  const invalid = value.trim() !== '' && (parseNum(value) == null || parseNum(value)! < 0)
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="field-input">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          autoFocus={autoFocus}
          aria-invalid={invalid || undefined}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        {unit && <span className="field-unit">{unit}</span>}
      </span>
    </label>
  )
}

export function TextField({ label, value, onChange, autoFocus, placeholder }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; placeholder?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input type="text" value={value} autoFocus={autoFocus} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** A thin progress bar; turns to the "over" colour past 100 %. */
export function Meter({ value, max, tone }: { value: number; max: number; tone: 'kcal' | 'protein' | 'carbs' | 'fat' | 'water' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <span className={`meter meter-${tone}${max > 0 && value > max ? ' meter-over' : ''}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </span>
  )
}
