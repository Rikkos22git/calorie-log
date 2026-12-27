import { useState } from 'react'
import type { Food } from '../lib/types'
import { newId } from '../lib/actions'
import { parseLabel, type LabelResult } from '../lib/label'
import { NumberField, Sheet, TextField, numText, parseNum } from './ui'

const LABELS = { kcal: 'energy', protein: 'protein', carbs: 'carbs', fat: 'fat' } as const
type Key = keyof typeof LABELS
const KEYS = Object.keys(LABELS) as Key[]

/** Scanning code (barcode reader, label reader) loads only when someone scans. */
const loadScan = () => import('../lib/scan')

/** Create or edit a saved food: nutrition per 100 g, plus an optional named serving. Can fill itself by barcode or from a label photo. */
export function FoodEditor({
  food,
  initialName = '',
  onSave,
  onClose,
  onDelete,
}: {
  food?: Food
  initialName?: string
  onSave: (f: Food) => void
  onClose: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [kcal, setKcal] = useState(numText(food?.kcal))
  const [protein, setProtein] = useState(numText(food?.protein))
  const [carbs, setCarbs] = useState(numText(food?.carbs))
  const [fat, setFat] = useState(numText(food?.fat))
  const [servingName, setServingName] = useState(food?.servingName ?? '')
  const [servingGrams, setServingGrams] = useState(numText(food?.servingGrams))
  const [error, setError] = useState<string | null>(null)
  /** What the scanner is doing right now, shown in place of the scan buttons. */
  const [busy, setBusy] = useState<string | null>(null)
  const [scanNote, setScanNote] = useState<{ text: string; offerPhoto?: boolean } | null>(null)

  /** Fills the fields from a scan. Returns the nutrients it couldn't find. The person checks them before saving. */
  const fill = (r: LabelResult): Key[] => {
    const setters = { kcal: setKcal, protein: setProtein, carbs: setCarbs, fat: setFat }
    for (const k of KEYS) if (r.per100[k] != null) setters[k](numText(r.per100[k]))
    if (r.servingGrams != null && !servingGrams.trim()) {
      setServingGrams(numText(r.servingGrams))
      if (!servingName.trim()) setServingName('portion')
    }
    return KEYS.filter((k) => r.per100[k] == null)
  }
  const missingText = (missing: Key[]) =>
    missing.length ? `Not found: ${missing.map((k) => LABELS[k]).join(', ')}. Type ${missing.length === 1 ? 'it' : 'them'} in.` : ''
  const done = (...parts: string[]) => setScanNote({ text: [...parts, 'Check the numbers against the label before saving.'].filter(Boolean).join(' ') })

  const scanBarcode = async (file: File) => {
    setScanNote(null)
    try {
      setBusy('Reading the barcode…')
      const scan = await loadScan()
      const code = await scan.readBarcode(file)
      if (!code) return setScanNote({ text: 'No barcode found in that photo. Take it again closer and straight on, or take a photo of the nutrition table instead.', offerPhoto: true })
      setBusy(`Looking up ${code}…`)
      const r = await scan.lookupBarcode(code).catch(() => null)
      if (r === null) return setScanNote({ text: `Barcode ${code} found, but the lookup needs internet. Try again when you're online, or take a photo of the nutrition table.`, offerPhoto: true })
      if (r === 'missing') return setScanNote({ text: `Barcode ${code} isn't in Open Food Facts yet. Take a photo of the nutrition table instead.`, offerPhoto: true })
      if (r.name && !name.trim()) setName(r.name)
      const missing = fill(r)
      done(
        `Filled in from Open Food Facts (barcode ${code}).`,
        r.servingGrams != null ? `Its ${numText(r.servingGrams)} g portion is saved as a serving.` : '',
        missingText(missing),
      )
    } catch {
      setScanNote({ text: "The barcode reader couldn't start. Check your connection and try again, or type the numbers in." })
    } finally {
      setBusy(null)
    }
  }

  const scanLabel = async (file: File) => {
    setScanNote(null)
    try {
      setBusy('Getting the label reader ready…')
      const scan = await loadScan()
      const text = await scan.readLabelText(file, (p) => setBusy(`Reading the label… ${Math.round(p * 100)}%`))
      const r = parseLabel(text)
      if (!KEYS.some((k) => r.per100[k] != null))
        return setScanNote({ text: 'No nutrition numbers found in that photo. Take it again with the table filling the frame, flat and well lit, or type the numbers in.', offerPhoto: true })
      const missing = fill(r)
      done(
        r.converted
          ? `The label gives values per ${numText(r.servingGrams)} g portion, so they were converted to per 100 g. The portion is saved too, so you can log it as a portion or by grams.`
          : r.servingGrams != null
            ? `Filled in per 100 g, and the ${numText(r.servingGrams)} g portion is saved as a serving.`
            : 'Filled in per 100 g.',
        missingText(missing),
      )
    } catch {
      setScanNote({ text: "The label reader couldn't start. The first scan downloads it (about 8 MB), so it needs internet once. Try again, or type the numbers in." })
    } finally {
      setBusy(null)
    }
  }

  /** A button that opens the camera (or the photo library) and hands the photo to `onPhoto`. */
  const cameraButton = (label: string, onPhoto: (f: File) => void, primary = false) => (
    <label className={`btn btn-block camera-btn${primary ? ' btn-primary' : ''}`}>
      {label}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onPhoto(f)
        }}
      />
    </label>
  )

  const save = () => {
    const k = parseNum(kcal)
    const nums = [protein, carbs, fat].map((x) => (x.trim() === '' ? 0 : parseNum(x)))
    const sg = parseNum(servingGrams)
    const sn = servingName.trim()
    if (!name.trim()) return setError('Give the food a name.')
    if (k == null || k < 0) return setError('Enter the kcal per 100 g.')
    if (nums.some((n) => n == null || n < 0)) return setError('Protein, carbs and fat must be numbers (or blank for 0).')
    if ((sn && (sg == null || sg <= 0)) || (!sn && servingGrams.trim())) return setError('A serving needs both a name and its weight in grams, or neither.')
    const [p, c, f] = nums as number[]
    onSave({
      id: food?.id ?? newId(),
      name: name.trim(),
      kcal: k,
      protein: p,
      carbs: c,
      fat: f,
      servingName: sn || null,
      servingGrams: sn ? sg : null,
      ...(food?.updatedAt ? { updatedAt: food.updatedAt } : {}),
    })
  }

  return (
    <Sheet
      title={food ? 'Edit food' : 'New food'}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button type="button" className="btn btn-danger-text" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={save}>
            Save food
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Greek yoghurt" />
        {busy ? (
          <p className="scan-busy" role="status">
            <span className="spinner" aria-hidden="true" />
            {busy}
          </p>
        ) : (
          <div className="scan-actions">
            {cameraButton('Scan barcode', scanBarcode)}
            {cameraButton('Photo of label', scanLabel, !!scanNote?.offerPhoto)}
          </div>
        )}
        {scanNote && !busy && (
          <p className="banner" role="status">
            {scanNote.text}
          </p>
        )}
        <p className="form-section">Per 100 g</p>
        <div className="grid-2">
          <NumberField label="Energy" unit="kcal" value={kcal} onChange={setKcal} />
          <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} />
          <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
          <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
        </div>
        <p className="form-section">Serving (optional)</p>
        <div className="grid-2">
          <TextField label="Name" value={servingName} onChange={setServingName} placeholder="e.g. slice" />
          <NumberField label="Weight" unit="g" value={servingGrams} onChange={setServingGrams} />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
