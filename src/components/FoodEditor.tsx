import { useState } from 'react'
import type { Food } from '../lib/types'
import { newId } from '../lib/actions'
import { parseLabel } from '../lib/label'
import { NumberField, Sheet, TextField, numText, parseNum } from './ui'

const LABELS = { kcal: 'energy', protein: 'protein', carbs: 'carbs', fat: 'fat' } as const

/** Create or edit a saved food: nutrition per 100 g, plus an optional named serving. Can fill itself from a scanned label. */
export function FoodEditor({
  food,
  initialName = '',
  startScanning = false,
  onSave,
  onClose,
  onDelete,
}: {
  food?: Food
  initialName?: string
  /** Open with the label scanner showing. */
  startScanning?: boolean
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
  const [scanning, setScanning] = useState(startScanning)
  const [labelText, setLabelText] = useState('')
  const [scanNote, setScanNote] = useState<string | null>(null)

  /** Fills the fields from scanned label text. The person checks them before saving. */
  const fillFromLabel = () => {
    const r = parseLabel(labelText)
    const found = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((k) => r.per100[k] != null)
    if (!found.length) return setScanNote('No nutrition numbers found in that text. Scan again with the table filling the camera, or type the numbers in.')
    const setters = { kcal: setKcal, protein: setProtein, carbs: setCarbs, fat: setFat }
    for (const k of found) setters[k](numText(r.per100[k]))
    if (r.servingGrams != null && !servingGrams.trim()) {
      setServingGrams(numText(r.servingGrams))
      if (!servingName.trim()) setServingName('portion')
    }
    const missing = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((k) => r.per100[k] == null).map((k) => LABELS[k])
    setScanNote(
      [
        r.converted
          ? `The label gives values per ${numText(r.servingGrams)} g portion, so they were converted to per 100 g. The portion is saved too, so you can log it as a portion or by grams.`
          : r.servingGrams != null
            ? `Filled in per 100 g, and the ${numText(r.servingGrams)} g portion is saved as a serving.`
            : 'Filled in per 100 g.',
        missing.length ? `Not found: ${missing.join(', ')}. Type ${missing.length === 1 ? 'it' : 'them'} in.` : '',
        'Check the numbers against the label before saving.',
      ]
        .filter(Boolean)
        .join(' '),
    )
    setScanning(false)
    setLabelText('')
  }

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
        <TextField label="Name" value={name} onChange={setName} autoFocus={!food && !initialName && !startScanning} placeholder="e.g. Greek yoghurt" />
        {scanning ? (
          <div className="scan">
            <label className="field">
              <span className="field-label">Nutrition label</span>
              <textarea
                className="scan-text"
                rows={5}
                value={labelText}
                autoFocus={startScanning}
                onChange={(e) => setLabelText(e.target.value)}
                placeholder="Tap here, then tap Scan Text and point the camera at the nutrition table."
              />
            </label>
            <p className="hint">
              On iPhone: tap the box, choose <strong>Scan Text</strong> (the camera in a frame), fit the whole table in view, then tap <strong>Insert</strong>. You can also paste label text.
            </p>
            <div className="row-actions">
              <button type="button" className="btn" onClick={() => setScanning(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={!labelText.trim()} onClick={fillFromLabel}>
                Fill in numbers
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-block"
            onClick={() => {
              setScanNote(null)
              setScanning(true)
            }}
          >
            Scan nutrition label
          </button>
        )}
        {scanNote && (
          <p className="banner" role="status">
            {scanNote}
          </p>
        )}
        <p className="form-section">Per 100 g</p>
        <div className="grid-2">
          <NumberField label="Energy" unit="kcal" value={kcal} onChange={setKcal} autoFocus={!food && !!initialName && !startScanning} />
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
