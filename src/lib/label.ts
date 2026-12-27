/**
 * Reads nutrition numbers out of label text (from the on-phone label reader, see scan.ts).
 * English and Greek. Pure: the caller shows the result for the person to check before saving.
 *
 * Labels give values per 100 g, per portion, or both (two columns). Per-portion-only values are
 * converted to per 100 g (value × 100 / portion grams), and the portion is kept as the serving.
 */
import type { Nutrients } from './types'

export interface LabelResult {
  /** Per 100 g. Only the nutrients that were found. */
  per100: Partial<Nutrients>
  /** Portion size in grams, if the label states one. */
  servingGrams: number | null
  /** True when the numbers were given per portion and converted to per 100 g. */
  converted: boolean
}

/** Lower case, accents removed (so Greek tonos and dialytika don't matter), commas as decimal points. */
function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    // Common misreads of the label reader: ¢ for g, "keal" for kcal, "(309)" for "(30g)".
    .replace(/¢g?/g, 'g')
    .replace(/\bkeal\b/g, 'kcal')
    .replace(/\((\d+)9\)/g, '($1g)')
}

// No \b: it only knows Latin letters, so it never matches after Greek ones.
const GRAM = '(?:gr|g|γρ|γ)(?![a-zα-ω])'
const PORTION = /(serving|portion|μεριδα|μεριδας|τεμαχιο)/
const PER100 = new RegExp(`(100\\s*${GRAM}|100\\s*ml)`)
const KEYS: { key: keyof Nutrients; match: RegExp; not?: RegExp }[] = [
  { key: 'kcal', match: /(energy|energia|ενεργεια|kcal|θερμιδες|calories)/ },
  { key: 'fat', match: /(\bfat\b|λιπαρα|λιπη|λιπος)/, not: /(saturat|κορεσμεν|trans|mono|poly)/ },
  { key: 'carbs', match: /(carbohydrate|carbs|υδατανθρακ)/, not: /(sugar|σακχαρ|polyol)/ },
  { key: 'protein', match: /(protein|πρωτειν)/ },
]

type Num = { value: number; unit: string }

/** Numbers in a line with their unit, skipping percentages (% of reference intake). */
function numbers(line: string): Num[] {
  const out: Num[] = []
  for (const m of line.matchAll(/(<\s*)?(\d+(?:\.\d+)?)\s*(kj|kcal|mg|g|gr|γρ|γ|%)?/g)) {
    if (m[3] === '%') continue
    out.push({ value: Number(m[2]), unit: m[3] ?? '' })
  }
  return out
}

export function parseLabel(text: string): LabelResult {
  const lines = normalize(text)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
  const all = lines.join('\n')

  // Portion size: the first gram amount (other than 100) on a line that mentions a portion.
  let servingGrams: number | null = null
  for (const [i, line] of lines.entries()) {
    if (!PORTION.test(line)) continue
    const isGrams = (n: Num) => /^(g|gr|γρ|γ)$/.test(n.unit) && n.value > 0 && n.value !== 100
    // A two-row header can put "portion" on one line and its "(30 g)" on the next.
    const g = numbers(line).find(isGrams) ?? numbers((lines[i + 1] ?? '').match(/\([^)]*\)/)?.[0] ?? '').find(isGrams)
    if (g) {
      servingGrams = g.value
      break
    }
  }

  // Which columns exist, and in what order.
  const at100 = all.search(PER100)
  const atPortion = all.search(PORTION)
  const has100 = at100 >= 0
  const hasPortion = atPortion >= 0 && servingGrams != null
  const column = has100 ? (hasPortion && atPortion < at100 ? 1 : 0) : 0
  const converted = !has100 && hasPortion
  const scale = converted ? 100 / servingGrams! : 1

  const per100: Partial<Nutrients> = {}
  for (const [i, line] of lines.entries()) {
    for (const k of KEYS) {
      if (per100[k.key] != null || !k.match.test(line) || k.not?.test(line)) continue
      // The reader sometimes puts a row's numbers on the next line.
      let nums = numbers(line)
      if (!nums.length && lines[i + 1]) nums = numbers(lines[i + 1])
      let value: number | undefined
      if (k.key === 'kcal') {
        let kcal = nums.filter((n) => n.unit === 'kcal')
        const kj = nums.filter((n) => n.unit === 'kj')
        // Labels often print kJ on the Energy row and kcal on the line under it.
        const below = lines[i + 1] ?? ''
        if (!kcal.length && !KEYS.some((o) => o.match.test(below.replaceAll('kcal', '')))) kcal = numbers(below).filter((n) => n.unit === 'kcal')
        if (kcal.length) value = kcal[Math.min(column, kcal.length - 1)].value
        else if (kj.length) value = kj[Math.min(column, kj.length - 1)].value / 4.184
        // "kcal 370 111" or US "Calories 230": no unit after the number. A bare "Energy 1550" could be kJ, so it's skipped.
        else if (/(kcal|calories|θερμιδες)/.test(line)) value = nums.filter((n) => n.unit === '' && n.value !== 100)[column]?.value
      } else {
        const grams = nums.filter((n) => n.unit !== 'kj' && n.unit !== 'kcal' && n.unit !== 'mg' && !(n.value === 100 && /^(g|gr|γρ|γ)$/.test(n.unit)))
        const g = grams[Math.min(column, grams.length - 1)]
        value = g?.value
        // Over 100 g per 100 g is impossible: the reader took the unit "g" for a trailing 9 or 0 ("179" for "17 g").
        if (g && !g.unit && value! * scale > 100 && /[90]$/.test(String(value))) value = Number(String(value).slice(0, -1))
      }
      if (value != null) per100[k.key] = Math.round(value * scale * 10) / 10
    }
  }
  return { per100, servingGrams, converted }
}
