// Checks nutrition math, actions, parsing and sync logic against numbers worked out by hand.
//   npx rolldown scripts/check-logic.ts --format esm --platform node -o node_modules/.cache/check-logic.mjs && node node_modules/.cache/check-logic.mjs
// Add --sync (with node --env-file=.env.local) to also run two simulated devices against the
// real Supabase functions; that creates one throwaway account (logic-check-*@example.com).
import { createClient } from '@supabase/supabase-js'
import { addWater, deleteWater, copyMeal, deleteEntry, deleteFood, entryFromFood, mergeImport, newId, saveEntry, saveFood, saveSettings, setWeight, saveExercise, deleteWeight } from '../src/lib/actions'
import { calorieSeries, daySummary, entryNutrients, weeklyAverages, weightTrend } from '../src/lib/nutrition'
import { addDays, weekStart } from '../src/lib/dates'
import { emptyData, exportData, parseData } from '../src/lib/storage'
import { confirmPush, emptySynced, mergePull, pendingChanges, pullSince, stamp, type Payload, type Pulled, type Synced } from '../src/lib/sync'
import { isDay } from '../src/lib/records'
import { parseLabel } from '../src/lib/label'
import { isBarcode, parseProduct } from '../src/lib/off'
import { KINDS, type Food, type Kind, type StoreData } from '../src/lib/types'

let failures = 0
function check(ok: boolean, label: string, detail?: unknown) {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail !== undefined && !ok ? `  (${JSON.stringify(detail)})` : ''}`)
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

// ---- Nutrition math ------------------------------------------------------------------
const oats: Food = { id: 'oats', name: 'Oats', kcal: 370, protein: 13, carbs: 60, fat: 7, servingName: 'bowl', servingGrams: 40 }
const yog: Food = { id: 'yog', name: 'Yoghurt', kcal: 60, protein: 10, carbs: 4, fat: 0.5, servingName: null, servingGrams: null }

const e1 = entryFromFood(oats, '2026-12-21', 'breakfast', 80, 2, 'e1') // 2 bowls = 80 g
const n1 = entryNutrients(e1)
check(near(n1.kcal, 296) && near(n1.protein, 10.4) && near(n1.carbs, 48) && near(n1.fat, 5.6), '80 g oats = 296 kcal, P 10.4, C 48, F 5.6', n1)
check(e1.servings === 2 && e1.servingName === 'bowl' && e1.grams === 80, 'Servings are recorded for display, grams are the truth')
const e2 = entryFromFood(yog, '2026-12-21', 'breakfast', 150, null, 'e2')
check(near(entryNutrients(e2).kcal, 90) && near(entryNutrients(e2).fat, 0.75), '150 g yoghurt = 90 kcal, F 0.75')
check(e2.servingName === null, 'No serving name when logged by grams')
const quick = { id: 'q1', day: '2026-12-21', meal: 'snacks' as const, foodId: null, name: 'Cake', grams: null, servings: null, servingName: null, kcal: 350, protein: 4, carbs: 45, fat: 17 }
check(entryNutrients(quick).kcal === 350, 'Quick add counts its own numbers, not per 100 g')

let d: StoreData = emptyData()
d = saveSettings(d, { ...d.settings, kcal: 2000, protein: 150, carbs: 200, fat: 60, updatedAt: 1 })
d = saveFood(saveFood(d, oats), yog)
d = saveEntry(saveEntry(saveEntry(d, e1), e2), quick)
d = saveExercise(d, { id: 'x1', day: '2026-12-21', name: 'Run', kcal: 300 })
d = addWater(addWater(d, '2026-12-21', 250, 'w1'), '2026-12-21', 500, 'w2')
d = setWeight(d, '2026-12-21', 80)
const s = daySummary(d, '2026-12-21')
check(near(s.eaten.kcal, 296 + 90 + 350), 'Day total 736 kcal', s.eaten.kcal)
check(near(s.byMeal.breakfast.kcal, 386) && s.byMeal.snacks.kcal === 350 && s.byMeal.lunch.kcal === 0, 'Breakfast 386, snacks 350, lunch 0')
check(s.exerciseKcal === 300 && s.budget === 2300 && near(s.remaining, 2300 - 736), 'Budget = 2000 + 300 exercise; 1564 left', s)
check(s.waterMl === 750 && s.weightKg === 80, 'Water 750 ml, weight 80 kg')
check(daySummary(d, '2026-12-22').remaining === 2000, 'Another day has the plain target')

// ---- Dates and trends --------------------------------------------------------------------
check(addDays('2026-12-31', 1) === '2027-01-01' && addDays('2026-03-01', -1) === '2026-02-28', 'addDays across a year and a month')
check(addDays('2026-03-29', 1) === '2026-03-30' && addDays('2026-10-25', 1) === '2026-10-26', 'addDays across both DST changes')
check(weekStart('2026-12-21') === '2026-12-21' && weekStart('2026-12-27') === '2026-12-21' && weekStart('2027-01-01') === '2026-12-28', 'Weeks start on Monday')

let w = emptyData()
for (const [day, kg] of [['2026-12-01', 80], ['2026-12-03', 79], ['2026-12-07', 78], ['2026-12-08', 81], ['2026-12-20', 77]] as const) w = setWeight(w, day, kg)
const trend = weightTrend(w)
check(trend.map((p) => p.day).join() === '2026-12-01,2026-12-03,2026-12-07,2026-12-08,2026-12-20', 'Weigh-ins oldest first')
check(trend[2].avgKg === 79, '7 Dec average = (80+79+78)/3 = 79 (1–7 Dec)', trend[2])
check(trend[3].avgKg === (79 + 78 + 81) / 3, '8 Dec average drops 1 Dec: (79+78+81)/3', trend[3])
check(trend[4].avgKg === 77, '20 Dec stands alone: 77')
check(weightTrend(w, '2026-12-08')[0].avgKg === trend[3].avgKg, 'A later start keeps averages that reach back before it')
check(setWeight(w, '2026-12-20', 76.5).weights.filter((x) => x.day === '2026-12-20').length === 1, 'One weigh-in per day: a second one replaces it')

const series = calorieSeries(d, '2026-12-20', '2026-12-22')
check(series.length === 3 && !series[0].logged && series[1].logged && near(series[1].kcal, 736) && series[1].budget === 2300 && series[2].budget === 2000, 'Calorie series: one point per day, budget includes exercise', series)

let wk = d
wk = saveEntry(wk, { ...quick, id: 'q2', day: '2026-12-23', kcal: 1000, protein: 50, carbs: 100, fat: 40 }) // same week
wk = saveEntry(wk, { ...quick, id: 'q3', day: '2026-12-28', kcal: 1800, protein: 120, carbs: 150, fat: 70 }) // next week
const weeks = weeklyAverages(wk, '2026-12-01', '2026-12-31')
check(weeks.length === 2 && weeks[0].week === '2026-12-21' && weeks[0].days === 2, 'Week of 21 Dec has 2 logged days')
check(near(weeks[0].kcal, (736 + 1000) / 2) && near(weeks[0].protein, (10.4 + 15 + 4 + 50) / 2), 'Averages are per logged day: (736+1000)/2 kcal', weeks[0])
check(weeks[1].kcal === 1800 && weeks[1].days === 1, 'Next week: 1800 over 1 day')

// ---- Actions ------------------------------------------------------------------------------
let ids = 0
const copied = copyMeal(d, '2026-12-21', 'breakfast', '2026-12-22', 'breakfast', () => `c${++ids}`)
const today = copied.entries.filter((e) => e.day === '2026-12-22')
check(today.length === 2 && today.every((e) => e.meal === 'breakfast' && e.id.startsWith('c') && e.updatedAt === undefined), 'Copy meal: 2 new entries with new ids, no old timestamps')
check(copied.entries.filter((e) => e.day === '2026-12-21').length === 3, 'Copy meal leaves the source day alone')
check(copyMeal(d, '2026-12-25', 'lunch', '2026-12-22', 'lunch') === d, 'Copying an empty meal changes nothing')

const editedFood = saveFood(d, { ...oats, kcal: 999 })
check(entryNutrients(editedFood.entries.find((e) => e.id === 'e1')!).kcal === 296, 'Editing a food does not change past entries')
check(deleteFood(d, 'oats').entries.length === 3, 'Deleting a food keeps its past entries')
check(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(newId()), 'newId is a v4 UUID')

// ---- Parsing and import --------------------------------------------------------------------
const round = parseData(exportData(d))
check(JSON.stringify(round.entries.map((e) => entryNutrients(e).kcal)) === JSON.stringify(d.entries.map((e) => entryNutrients(e).kcal)) && round.foods.length === 2, 'Export then parse keeps everything')
let threw = ''
try {
  parseData('{"version":2,"sessions":[]}')
} catch (err) {
  threw = (err as Error).message
}
check(threw === 'This file is not a Calorie Log backup.', 'A foreign file is refused with a readable message', threw)
const messy = parseData(JSON.stringify({ version: 1, settings: { kcal: 'lots' }, foods: [{ id: 'f', name: 'X', kcal: '5' }, { name: 'no id' }, null], entries: [{ id: 'e', day: 'yesterday' }, { id: 'ok', day: '2026-12-01', meal: 'brunch', grams: 50, kcal: 100 }] }))
check(messy.settings.kcal === 2000 && messy.foods.length === 1 && messy.foods[0].kcal === 0, 'Bad numbers fall back; records without ids are dropped', messy.foods)
check(messy.entries.length === 1 && messy.entries[0].meal === 'snacks' && messy.entries[0].protein === 0, 'Entries with a bad day are dropped; an unknown meal becomes snacks')

const older = { ...d, entries: d.entries.map((e) => ({ ...e, updatedAt: 5 })) }
const newerBackup = { ...d, entries: [{ ...d.entries[0], grams: 120, updatedAt: 10 }, { ...d.entries[1], grams: 1, updatedAt: 1 }, { ...quick, id: 'new-one', updatedAt: 3 }] }
const merged = mergeImport(older, newerBackup)
check(merged.added === 1 && merged.updated === 1, 'Import: 1 added, 1 newer edit replaced', merged)
check(merged.data.entries.find((e) => e.id === 'e2')!.grams === 150, 'Import: an older edit in the backup loses')
check(merged.data.entries.length === 4, 'Import never deletes (the backup lacked the cake)')
const again = mergeImport(merged.data, newerBackup)
check(again.added === 0 && again.updated === 0, 'Importing the same file twice adds nothing')

// ---- Label scanning (text as the label reader gives it) ------------------------------------------
const L = (t: string) => parseLabel(t)
const same100 = (r: ReturnType<typeof parseLabel>, kcal: number, fat: number, carbs: number, protein: number) =>
  r.per100.kcal === kcal && r.per100.fat === fat && r.per100.carbs === carbs && r.per100.protein === protein
let lr = L(`Typical values Per 100g Per serving (30g)\nEnergy 1550kJ/370kcal 465kJ/111kcal\nFat 7.0g 2.1g\nof which saturates 1.2g 0.4g\nCarbohydrate 60g 18g\nof which sugars 1.1g 0.3g\nProtein 13g 3.9g`)
check(same100(lr, 370, 7, 60, 13) && lr.servingGrams === 30 && !lr.converted, 'Label: per-100 g column read, 30 g portion kept, saturates and sugars skipped', lr)
lr = L(`Per serving (30g) Per 100g\nEnergy 111kcal 370kcal\nFat 2.1g 7g\nCarbohydrate 18g 60g\nProtein 3.9g 13g`)
check(same100(lr, 370, 7, 60, 13) && lr.servingGrams === 30, 'Label: per-100 g read from the second column when the portion comes first', lr)
lr = L(`Serving size 30 g\nPer serving\nEnergy 120 kcal\nFat 4,5 g\nSaturated fat 1 g\nCarbohydrate 15 g\nProtein 6 g`)
check(same100(lr, 400, 15, 50, 20) && lr.servingGrams === 30 && lr.converted, 'Label: portion-only (30 g) converted: 120 kcal × 100/30 = 400, fat 4.5 → 15', lr)
lr = L(`Ανά 100γρ Ανά μερίδα (25γρ)\nΕνέργεια 2100kJ / 502kcal 525kJ / 126kcal\nΛιπαρά 28γρ 7γρ\nεκ των οποίων κορεσμένα 15γρ 3,8γρ\nΥδατάνθρακες 55γρ 13,8γρ\nεκ των οποίων σάκχαρα 30γρ 7,5γρ\nΠρωτεΐνες 6,5γρ 1,6γρ`)
check(same100(lr, 502, 28, 55, 6.5) && lr.servingGrams === 25, 'Label: Greek two-column label, accents and γρ handled', lr)
lr = L(`Μερίδα 40γρ\nΑνά μερίδα\nΕνέργεια 640kJ / 152kcal\nΛίπη 2γρ\nΥδατάνθρακες 26γρ\nΠρωτεΐνες 5,2γρ`)
check(same100(lr, 380, 5, 65, 13) && lr.converted, 'Label: Greek portion-only (40 γρ) converted to per 100 g', lr)
lr = L(`Per 100 g\nEnergy 1550 kJ\nFat 7 g\nCarbohydrate 60 g\nProtein 13 g`)
check(lr.per100.kcal === 370.5 && lr.servingGrams === null, 'Label: kJ only converted to kcal (1550 / 4.184 = 370.5)', lr)
lr = L(`Nutrition Facts\nServing size 2/3 cup (55g)\nCalories 230\nTotal Fat 8g 10%\nSaturated Fat 1g 5%\nTrans Fat 0g\nTotal Carbohydrate 37g 13%\nProtein 3g`)
check(same100(lr, 418.2, 14.5, 67.3, 5.5) && lr.servingGrams === 55, 'Label: US layout, % values ignored, 55 g serving converted (230 × 100/55 = 418.2)', lr)
check(Object.keys(L('hello world').per100).length === 0, 'Label: text without nutrition finds nothing')
lr = L(`Nutrition information Per 100g  Per portion (40g)\nEnergy   1621kJ   648kJ\n         385kcal  154kcal\nFat      6.4g     2.6g\nCarbohydrate   67g   27g\nProtein   11 g   4.4 g`)
check(same100(lr, 385, 6.4, 67, 11) && lr.servingGrams === 40, 'Label: reader output with wide gaps and kcal on its own line', lr)

lr = L("Alatpogikn dnAwon / Nutrition declaration Διατροφική δήλωση / Nutrition declaration\nAva 100g/ Ava pepida Ανά Ανά μερίδα\nPer 100g             (309) Per\n1803 kJ         541 kJ kJ kJ\nEvépyela / Energy Ενέργεια / Energy\n430 kcal         129 kcal kcal kcal\nAnapa / Fat                                       16g             4.8¢g Λιπαρά / Fat\nEK TWV omolwv Kopeopéva / εκ των οποίων κορεσµένα /\nof which saturates                             32g              1.09 of which saturates\nYdatavOpakeg / Carbohydrate                 58g               179 Υδατάνθρακες / Carbohydrate\n£K TWV omolwv agdkyapa / of εκ των οποίων σάκχαρα / οἵ\nwhich sugars                                  21g             6.39 which sugars\nMNpwTelveg / Protein                               12g              364g Πρωτεΐνες / Protein\nANGTL/ Salt                                  049          0.12g Αλάτι / Salt")
check(same100(lr, 430, 16, 58, 12) && lr.servingGrams === 30 && !lr.converted, 'Label: real reader output of a Greek/English table (two readings merged, "(309)" for "(30g)", ¢ for g)', lr)
lr = L(`Per 100g\nFat 16g\nCarbohydrate 179\nProtein 12g`)
check(lr.per100.carbs === 17, 'Label: "179" on a per-100 g row is read as 17 g (over 100 g is impossible)', lr)

// ---- Barcode lookup (Open Food Facts responses) --------------------------------------------------
check(isBarcode('5201234567890') && isBarcode('12345670') && !isBarcode('1234') && !isBarcode('52012a4567890'), 'Barcode: 8–14 digits only')
let pr = parseProduct({ status: 1, product: { product_name: 'Strained yoghurt 2%', brands: 'Fage, Fage International', serving_quantity: 170, serving_quantity_unit: 'g', nutriments: { 'energy-kcal_100g': 73.4, proteins_100g: 10.32, carbohydrates_100g: '3,1', fat_100g: 2 } } })
check(!!pr && same100(pr, 73, 2, 3.1, 10.3) && pr.servingGrams === 170 && pr.name === 'Fage Strained yoghurt 2%' && !pr.converted, 'Barcode: numbers rounded, brand added, 170 g portion kept', pr)
pr = parseProduct({ status: 1, product: { product_name: 'Barilla Spaghetti n.5', brands: 'Barilla', serving_quantity: 1, serving_quantity_unit: 'piece', nutriments: { 'energy-kj_100g': 1521, proteins_100g: 12, carbohydrates_100g: 71, fat_100g: 2 } } })
check(!!pr && pr.per100.kcal === 364 && pr.servingGrams === null && pr.name === 'Barilla Spaghetti n.5', 'Barcode: kJ only → 1521 / 4.184 = 364 kcal; a non-gram serving is ignored; brand not doubled', pr)
check(parseProduct({ status: 0, status_verbose: 'product not found' }) === null && parseProduct({ status: 1, product: { product_name: 'Water', nutriments: {} } }) === null && parseProduct(null) === null, 'Barcode: unknown product or no numbers gives nothing')

// ---- Sync, against an in-memory copy of push_changes / pull_changes ---------------------------
type Row = Record<string, unknown> & { id: string; updatedAt: number; deleted: boolean; seq: number }
class FakeServer {
  seq = 0
  settings: (StoreData['settings'] & { seq: number }) | null = null
  tables: Record<Kind, Map<string, Row>> = { foods: new Map(), entries: new Map(), water: new Map(), exercise: new Map(), weights: new Map() }
  push(p: Payload) {
    const t = (x: { updatedAt?: number }) => x.updatedAt ?? 0
    if (p.settings && (!this.settings || this.settings.updatedAt! < t(p.settings))) this.settings = { ...p.settings, seq: ++this.seq }
    for (const kind of KINDS)
      for (const r of p[kind]) {
        const old = this.tables[kind].get(r.id)
        if (!old || old.updatedAt < t(r)) this.tables[kind].set(r.id, { ...r, updatedAt: t(r), deleted: false, seq: ++this.seq })
        else old.seq = ++this.seq // rejected: bump synced_at so the sender pulls the winner
      }
    for (const del of p.deletes) {
      const old = this.tables[del.kind].get(del.id)
      if (!old || old.updatedAt < del.updatedAt) this.tables[del.kind].set(del.id, { ...(old ?? { id: del.id }), updatedAt: del.updatedAt, deleted: true, seq: ++this.seq } as Row)
      else old.seq = ++this.seq
    }
  }
  pull(since: string): Pulled {
    const after = Number(since.slice(0, 4) === '1970' ? 0 : Date.parse(since) - Date.parse('2000-01-01T00:00:00Z'))
    const pick = (kind: Kind) => [...this.tables[kind].values()].filter((r) => r.seq > after).map(({ seq: _, ...r }) => r)
    const out = { now: new Date(Date.parse('2000-01-01T00:00:00Z') + this.seq + 2 * 60_000).toISOString(), settings: this.settings && this.settings.seq > after ? this.settings : null } as Pulled
    for (const kind of KINDS) (out[kind] as unknown[]) = pick(kind)
    return out
  }
}

class Device {
  data = emptyData()
  synced: Synced = emptySynced()
  constructor(public server: FakeServer) {}
  edit(fn: (x: StoreData) => StoreData, now: number) {
    this.data = stamp(this.data, fn(this.data), now)
  }
  sync(now: number) {
    const p = pendingChanges(this.data, this.synced, now)
    if (p) {
      this.server.push(p)
      this.synced = confirmPush(this.synced, p)
    }
    const m = mergePull(this.data, this.synced, this.server.pull(pullSince(this.synced.cursor)))
    this.data = m.data
    this.synced = m.synced
  }
}

{
  const server = new FakeServer()
  const A = new Device(server)
  const B = new Device(server)
  A.edit((x) => saveSettings(saveFood(x, oats), { ...x.settings, kcal: 1800 }), 100)
  A.edit((x) => saveEntry(x, e1), 101)
  A.sync(102)
  B.sync(103)
  check(B.data.foods.length === 1 && B.data.entries.length === 1 && B.data.settings.kcal === 1800, 'B receives A’s food, entry and targets')
  check(pendingChanges(B.data, B.synced) === null, 'B has nothing to send after receiving')

  B.edit((x) => saveEntry(x, { ...x.entries[0], grams: 120 }), 200)
  A.edit((x) => saveEntry(x, { ...x.entries[0], grams: 60 }), 150)
  A.sync(201)
  B.sync(202)
  A.sync(203)
  check(A.data.entries[0].grams === 120 && B.data.entries[0].grams === 120, 'Conflicting edits: the newer one (B, t=200) wins on both')

  A.edit((x) => deleteEntry(x, 'e1'), 300)
  A.sync(301)
  B.sync(302)
  check(B.data.entries.length === 0, 'A delete reaches the other device')
  check(server.tables.entries.get('e1')?.deleted === true, 'The server keeps a delete marker')

  B.edit((x) => addWater(x, '2026-12-21', 250, 'wb'), 400)
  A.edit((x) => addWater(x, '2026-12-21', 250, 'wa'), 401)
  A.sync(402)
  B.sync(403)
  A.sync(404)
  check(daySummary(A.data, '2026-12-21').waterMl === 500 && daySummary(B.data, '2026-12-21').waterMl === 500, 'Water added offline on two devices: both count (500 ml)')

  B.edit((x) => setWeight(x, '2026-12-21', 80.2), 500)
  A.edit((x) => setWeight(x, '2026-12-21', 80.6), 501)
  B.sync(502)
  A.sync(503)
  B.sync(504)
  check(A.data.weights.length === 1 && B.data.weights.length === 1 && B.data.weights[0].kg === 80.6, 'Same-day weigh-ins converge on one record (newest wins)')
  A.edit((x) => deleteWeight(x, '2026-12-21'), 600)
  A.sync(601)
  A.edit((x) => setWeight(x, '2026-12-21', 79.9), 700)
  A.sync(701)
  B.sync(702)
  check(B.data.weights[0]?.kg === 79.9, 'A weigh-in deleted then re-entered the same day comes back')

  // An old backup imported after a delete: the server rejects the older copy, and the device follows the server.
  A.edit((x) => saveEntry(x, { ...e2, id: 'zombie' }), 710)
  A.sync(711)
  B.sync(712)
  B.edit((x) => deleteEntry(x, 'zombie'), 720)
  B.sync(721)
  A.sync(722)
  A.edit((x) => mergeImport(x, { ...emptyData(), entries: [{ ...e2, id: 'zombie', updatedAt: 715 }] }).data, 730)
  check(A.data.entries.some((e) => e.id === 'zombie'), 'Import brings the old entry back on this device first')
  A.sync(731)
  A.sync(732)
  check(!A.data.entries.some((e) => e.id === 'zombie') && !B.data.entries.some((e) => e.id === 'zombie'), 'A rejected older copy is replaced by the server’s newer delete: devices agree')
  check(pendingChanges(A.data, A.synced) === null, 'Nothing left to send after following the server')

  // A device that lost its working copy restarts sync: everything comes back, nothing is deleted.
  const serverRows = server.tables.foods.size + server.tables.water.size
  const C = new Device(server)
  C.synced = emptySynced() // what the store does when loadData reports `fresh`
  C.sync(800)
  check(C.data.foods.length === 1 && C.data.water.length === 2 && C.data.settings.kcal === 1800, 'A fresh device pulls everything back')
  check([...server.tables.foods.values(), ...server.tables.water.values()].every((r) => !r.deleted) && server.tables.foods.size + server.tables.water.size === serverRows, 'A fresh device deletes nothing on the server')
  check(pendingChanges(C.data, C.synced) === null, 'A fresh device has nothing to send after one sync')

  // Placeholder targets on a fresh device never overwrite real ones.
  check(C.data.settings.updatedAt! > 0 && server.settings?.kcal === 1800, 'Untouched default targets are not pushed over real ones')

  // An already-synced device opening a new app version (re-parsed data) has nothing to send.
  const reparsed = parseData(exportData(A.data))
  check(pendingChanges(reparsed, A.synced) === null, 'Re-reading saved data (an app update) sends nothing and deletes nothing')

  // A phone whose clock runs behind still wins with an edit made after pulling the newer version.
  A.edit((x) => saveFood(x, { ...x.foods[0], name: 'Oats (B)' }), 5000)
  A.sync(5001)
  B.sync(5002)
  B.edit((x) => saveFood(x, { ...x.foods[0], name: 'Oats (late clock)' }), 4000)
  B.edit((x) => deleteWater(x, 'wa'), 4000)
  B.sync(4001)
  A.sync(5003)
  check(A.data.foods[0].name === 'Oats (late clock)' && B.data.foods[0].name === 'Oats (late clock)', 'An edit from a device with a slow clock is not lost')
  check(!A.data.water.some((x) => x.id === 'wa'), 'A delete from a device with a slow clock is not lost')
}

check(isDay('2026-12-31') && isDay('2028-02-29') && !isDay('2026-13-45') && !isDay('2026-02-29') && !isDay('26-1-1'), 'Only real calendar days count as days')
check(parseData(JSON.stringify({ version: 1, entries: [{ id: 'bad', day: '2026-02-30' }] })).entries.length === 0, 'An entry on 30 February is dropped on load')
check(pullSince('2026-12-21T10:00:00.000Z') === '2026-12-21T09:58:00.000Z', 'Pull overlaps the last one by 2 minutes')

// ---- Optional: two devices through the real Supabase functions -----------------------------
if (process.argv.includes('--sync')) {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Run with node --env-file=.env.local')
  const c = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error } = await c.auth.signUp({ email: `logic-check-${Date.now()}@example.com`, password: `pw-${crypto.randomUUID()}` })
  if (error || !auth.session) throw new Error(`Sign-up failed: ${error?.message ?? 'no session (is email confirmation on?)'}`)
  const remote = {
    async sync(dev: { data: StoreData; synced: Synced }, now: number) {
      const p = pendingChanges(dev.data, dev.synced, now)
      if (p) {
        const r = await c.rpc('push_changes', { payload: p })
        if (r.error) throw r.error
        dev.synced = confirmPush(dev.synced, p)
      }
      const r = await c.rpc('pull_changes', { since: pullSince(dev.synced.cursor) })
      if (r.error) throw r.error
      const m = mergePull(dev.data, dev.synced, r.data as Pulled)
      dev.data = m.data
      dev.synced = m.synced
    },
  }
  const A = { data: emptyData(), synced: emptySynced() }
  const B = { data: emptyData(), synced: emptySynced() }
  const t0 = Date.now()
  A.data = stamp(A.data, saveEntry(saveFood(saveSettings(A.data, { ...A.data.settings, kcal: 1900 }), oats), e1), t0)
  A.data = stamp(A.data, addWater(setWeight(A.data, '2026-12-21', 81), '2026-12-21', 300, newId()), t0)
  await remote.sync(A, t0 + 1)
  await remote.sync(B, t0 + 2)
  check(B.data.entries[0]?.grams === 80 && B.data.foods[0]?.servingName === 'bowl' && B.data.settings.kcal === 1900, 'Server: B receives A’s entry, food and targets')
  check(B.data.weights[0]?.kg === 81 && B.data.water[0]?.ml === 300, 'Server: B receives weigh-in and water')
  check(pendingChanges(B.data, B.synced) === null, 'Server: B has nothing to send')
  B.data = stamp(B.data, saveEntry(B.data, { ...B.data.entries[0], grams: 100 }), t0 + 10)
  A.data = stamp(A.data, saveEntry(A.data, { ...A.data.entries[0], grams: 50 }), t0 + 5)
  await remote.sync(B, t0 + 11)
  await remote.sync(A, t0 + 12)
  check(A.data.entries[0]?.grams === 100, 'Server: the newer edit wins over an older one pushed later')
  A.data = stamp(A.data, deleteEntry(A.data, 'e1'), t0 + 20)
  await remote.sync(A, t0 + 21)
  await remote.sync(B, t0 + 22)
  check(B.data.entries.length === 0, 'Server: a delete reaches the other device')
  console.log(`Test account: ${auth.user!.id}`)
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
