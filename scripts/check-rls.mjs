// Checks Row Level Security and the sync functions against the Supabase project in .env.local.
// Creates two throwaway accounts (rls-check-*@example.com), so only run it on purpose:
//   node --env-file=.env.local scripts/check-rls.mjs
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY')

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`)
}

async function account(tag) {
  const c = client()
  const email = `rls-check-${tag}-${Date.now()}@example.com`
  const { data, error } = await c.auth.signUp({ email, password: `pw-${crypto.randomUUID()}` })
  if (error || !data.session) throw new Error(`Sign-up ${tag} failed: ${error?.message ?? 'no session (is email confirmation on?)'}`)
  return { c, id: data.user.id }
}

const TABLES = ['settings', 'foods', 'entries', 'water', 'exercise', 'weights']
const t = Date.now()
const entry = (grams, updatedAt) => ({
  id: 'ent-1', day: '2026-12-21', meal: 'breakfast', foodId: 'food-1', name: 'Oats', grams, servings: 2, servingName: 'bowl',
  kcal: 370, protein: 13, carbs: 60, fat: 7, updatedAt,
})
const payload = {
  settings: { kcal: 1800, protein: 140, carbs: 180, fat: 60, waterMl: 2500, waterStepMl: 330, updatedAt: t },
  foods: [{ id: 'food-1', name: 'Oats', kcal: 370, protein: 13, carbs: 60, fat: 7, servingName: 'bowl', servingGrams: 40, updatedAt: t }],
  entries: [entry(80, t)],
  water: [{ id: 'wat-1', day: '2026-12-21', ml: 250, updatedAt: t }],
  exercise: [{ id: 'exe-1', day: '2026-12-21', name: 'Run', kcal: 300, updatedAt: t }],
  weights: [{ id: '2026-12-21', day: '2026-12-21', kg: 80.4, updatedAt: t }],
  deletes: [],
}

const A = await account('a')
const B = await account('b')
const epoch = '1970-01-01T00:00:00Z'

let r = await A.c.rpc('push_changes', { payload })
check(!r.error, 'A pushes targets, a food, an entry, water, exercise and a weigh-in', r.error?.message)
r = await A.c.rpc('pull_changes', { since: epoch })
const d = r.data
check(d?.settings?.kcal === 1800 && d.settings.waterStepMl === 330, 'A pulls the targets back')
check(d?.foods?.[0]?.servingGrams === 40 && d.entries?.[0]?.grams === 80 && d.entries[0].day === '2026-12-21' && d.entries[0].servingName === 'bowl', 'A pulls the food and entry back, day as YYYY-MM-DD')
check(d?.water?.[0]?.ml === 250 && d.exercise?.[0]?.kcal === 300 && d.weights?.[0]?.kg === 80.4, 'A pulls water, exercise and weigh-in back')

r = await B.c.rpc('pull_changes', { since: epoch })
check(r.data && r.data.settings === null && TABLES.slice(1).every((k) => r.data[k].length === 0), 'B pulls nothing of A’s')
for (const table of TABLES) {
  r = await B.c.from(table).select('*')
  check(!r.error && r.data.length === 0, `B cannot read A’s ${table}`, r.error?.message)
}
r = await B.c.from('entries').update({ name: 'hacked' }).eq('id', 'ent-1').select()
check(!r.error && r.data.length === 0, 'B cannot update A’s entry', r.error?.message)
r = await B.c.from('foods').delete().eq('id', 'food-1').select()
check(!r.error && r.data.length === 0, 'B cannot delete A’s food', r.error?.message)
r = await B.c.from('entries').insert({ user_id: A.id, id: 'planted', day: '2026-12-21', name: 'x', updated_at: t })
check(!!r.error, 'B cannot insert a row owned by A', r.error?.code)

r = await B.c.rpc('push_changes', { payload: { entries: [{ ...entry(5, t), name: 'B’s own' }] } })
check(!r.error, 'B can push an entry with the same id as A’s', r.error?.message)
r = await A.c.rpc('pull_changes', { since: epoch })
check(r.data?.entries?.[0]?.name === 'Oats' && r.data.entries[0].grams === 80, 'A’s entry is untouched by B’s push')

const anon = client()
for (const table of TABLES) {
  r = await anon.from(table).select('*')
  check(!!r.error || r.data.length === 0, `Signed-out visitors read no ${table}`, r.error?.code)
}
r = await anon.rpc('pull_changes', { since: epoch })
check(!!r.error, 'Signed-out visitors cannot call pull_changes', r.error?.code)
r = await anon.rpc('push_changes', { payload })
check(!!r.error, 'Signed-out visitors cannot call push_changes', r.error?.code)

r = await A.c.rpc('push_changes', { payload: { entries: [entry(999, t - 1000)], settings: { ...payload.settings, kcal: 3000, updatedAt: t - 1000 } } })
r = await A.c.rpc('pull_changes', { since: epoch })
check(r.data?.entries?.[0]?.grams === 80, 'An older edit does not overwrite a newer entry')
check(r.data?.settings?.kcal === 1800, 'Older targets do not overwrite newer ones')
r = await A.c.rpc('push_changes', { payload: { foods: [{ ...payload.foods[0], name: 'Stale', updatedAt: t - 1000 }] } })
r = await A.c.rpc('pull_changes', { since: new Date(Date.now() - 1000).toISOString() })
check(r.data?.foods?.[0]?.name === 'Oats' && r.data?.entries?.[0]?.grams === 80, 'A rejected older push makes the sender pull the newer row next time')

r = await A.c.rpc('push_changes', { payload: { deletes: [{ kind: 'entries', id: 'ent-1', updatedAt: t + 1000 }, { kind: 'weights', id: '2026-12-21', updatedAt: t + 1000 }] } })
check(!r.error, 'A deletes the entry and the weigh-in', r.error?.message)
r = await A.c.rpc('pull_changes', { since: epoch })
check(r.data?.entries?.[0]?.deleted === true && r.data.weights?.[0]?.deleted === true, 'Pull reports both as deleted, so other devices remove them')
r = await A.c.rpc('push_changes', { payload: { entries: [entry(80, t + 500)] } })
r = await A.c.rpc('pull_changes', { since: epoch })
check(r.data?.entries?.[0]?.deleted === true, 'An edit older than the delete does not bring the entry back')
r = await A.c.rpc('push_changes', { payload: { weights: [{ id: '2026-12-21', day: '2026-12-21', kg: 79.8, updatedAt: t + 2000 }] } })
r = await A.c.rpc('pull_changes', { since: epoch })
check(r.data?.weights?.[0]?.deleted === false && r.data.weights[0].kg === 79.8, 'A newer weigh-in on the same day replaces the delete marker')

r = await A.c.rpc('push_changes', { payload: { deletes: [{ kind: 'settings', id: 'x', updatedAt: t + 3000 }] } })
check(!!r.error, 'A delete for an unknown kind is refused', r.error?.message)
r = await A.c.rpc('push_changes', { payload: { deletes: [{ kind: 'entries; drop table public.foods; --', id: 'x', updatedAt: t + 3000 }] } })
check(!!r.error, 'A crafted kind is refused (no SQL from the payload)', r.error?.message)

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
console.log(`Test accounts: ${A.id}, ${B.id}`)
process.exit(failures ? 1 : 0)
