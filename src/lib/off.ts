/**
 * Product lookup by barcode in Open Food Facts (openfoodfacts.org), a free public food database.
 * Only the barcode is sent. Pure parsing here; the fetch is in scan.ts.
 */
import type { LabelResult } from './label'

export interface ProductResult extends LabelResult {
  /** "Brand Product", or null when the database has no name. */
  name: string | null
}

/** EAN-8, UPC-A, EAN-13 and GTIN-14 are all 8 to 14 digits. */
export const isBarcode = (code: string) => /^\d{8,14}$/.test(code)

export const productUrl = (code: string) =>
  `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments,serving_quantity,serving_quantity_unit`

const num = (x: unknown): number | null => {
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
const round1 = (n: number) => Math.round(n * 10) / 10

/** Turns an Open Food Facts API response into per-100 g numbers. Null when the product isn't listed or has no numbers. */
export function parseProduct(json: unknown): ProductResult | null {
  const p = (json as { status?: number; product?: Record<string, unknown> } | null)?.product
  if (!p || (json as { status?: number }).status !== 1) return null
  const n = (p.nutriments ?? {}) as Record<string, unknown>
  // Energy: kcal when given, else kJ (energy-kj, or the generic energy, which is in kJ) ÷ 4.184.
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g'])
  const kcal = num(n['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : null)
  const values = { kcal, protein: num(n['proteins_100g']), carbs: num(n['carbohydrates_100g']), fat: num(n['fat_100g']) }
  const per100: LabelResult['per100'] = {}
  for (const [k, v] of Object.entries(values)) if (v != null) per100[k as keyof typeof values] = k === 'kcal' ? Math.round(v) : round1(v)
  if (!Object.keys(per100).length) return null
  const unit = typeof p.serving_quantity_unit === 'string' ? p.serving_quantity_unit.toLowerCase() : 'g'
  const sq = num(p.serving_quantity)
  const name = [p.brands, p.product_name]
    .map((s) => (typeof s === 'string' ? s.split(',')[0].trim() : ''))
    .filter(Boolean)
  // The brand is often already in the product name.
  const label = name.length === 2 && name[1].toLowerCase().includes(name[0].toLowerCase()) ? name[1] : name.join(' ')
  return { name: label || null, per100, servingGrams: sq && unit === 'g' ? round1(sq) : null, converted: false }
}
