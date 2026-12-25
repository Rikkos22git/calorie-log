import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, formatShort, todayISO } from '../lib/dates'
import { calorieSeries, fmtGrams, fmtKcal, weeklyAverages, weightTrend } from '../lib/nutrition'
import { useStore } from '../lib/store'
import { numText } from '../components/ui'

const RANGES = [
  { id: 28, label: '4 weeks' },
  { id: 91, label: '3 months' },
  { id: 365, label: 'Year' },
]

const axis = { fontSize: 12, fill: 'var(--muted)' }

export function ProgressScreen() {
  const { data } = useStore()
  const [days, setDays] = useState(28)
  const to = todayISO()
  const from = addDays(to, -(days - 1))
  const weights = weightTrend(data, from)
  const calories = calorieSeries(data, from, to)
  const logged = calories.filter((c) => c.logged)
  const avgKcal = logged.length ? logged.reduce((t, c) => t + c.kcal, 0) / logged.length : null
  const avgBudget = logged.length ? logged.reduce((t, c) => t + c.budget, 0) / logged.length : null
  const weeks = weeklyAverages(data, from, to).reverse()
  const t = data.settings
  const latest = weights.at(-1)
  const first = weights[0]

  return (
    <div className="screen screen-wide">
      <header className="screen-head">
        <h1>Progress</h1>
      </header>
      <div className="segmented" role="radiogroup" aria-label="Period">
        {RANGES.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={days === r.id} onClick={() => setDays(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      <section className="card chart-card" aria-labelledby="weight-h">
        <header className="card-head">
          <h2 id="weight-h">Weight</h2>
          {latest && <span className="card-total">{numText(Math.round(latest.avgKg * 10) / 10)} kg avg</span>}
        </header>
        {latest && weights.length >= 2 ? (
          <>
            <p className="chart-note">
              7-day average {first.avgKg <= latest.avgKg ? 'up' : 'down'} {numText(Math.abs(Math.round((latest.avgKg - first.avgKg) * 10) / 10))} kg since {formatShort(first.day)}. Dots are weigh-ins.
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={weights} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="var(--separator)" />
                  <XAxis dataKey="day" tickFormatter={formatShort} tick={axis} minTickGap={24} stroke="var(--separator)" />
                  <YAxis domain={[(m: number) => Math.floor(m - 1), (m: number) => Math.ceil(m + 1)]} allowDecimals={false} tick={axis} stroke="var(--separator)" width={48} />
                  <Tooltip content={<WeightTip />} />
                  <Scatter dataKey="kg" fill="var(--muted)" />
                  <Line dataKey="avgKg" stroke="var(--accent)" strokeWidth={2.5} dot={false} type="monotone" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <p className="empty">Weigh in on two or more days in this period to see a trend.</p>
        )}
      </section>

      <section className="card chart-card" aria-labelledby="kcal-h">
        <header className="card-head">
          <h2 id="kcal-h">Calories</h2>
          {avgKcal != null && <span className="card-total">{fmtKcal(avgKcal)} kcal/day avg</span>}
        </header>
        {logged.length ? (
          <>
            <p className="chart-note">
              Average over {logged.length} logged {logged.length === 1 ? 'day' : 'days'}, against an average budget of {fmtKcal(avgBudget!)}. Days with nothing logged are left out.
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={calories.map((c) => ({ ...c, kcal: c.logged ? c.kcal : null }))} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="var(--separator)" />
                  <XAxis dataKey="day" tickFormatter={formatShort} tick={axis} minTickGap={24} stroke="var(--separator)" />
                  <YAxis tick={axis} stroke="var(--separator)" width={48} />
                  <Tooltip content={<KcalTip />} />
                  <Bar dataKey="kcal" fill="var(--kcal)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Line dataKey="budget" stroke="var(--ink)" strokeDasharray="4 3" strokeWidth={1.5} dot={false} type="stepAfter" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <p className="empty">Log food to see calories against your budget.</p>
        )}
      </section>

      <section className="card" aria-labelledby="macro-h">
        <header className="card-head">
          <h2 id="macro-h">Weekly averages</h2>
        </header>
        {weeks.length ? (
          <div className="table-wrap">
            <table className="table">
              <caption className="visually-hidden">Average per logged day, by week</caption>
              <thead>
                <tr>
                  <th scope="col">Week of</th>
                  <th scope="col">kcal</th>
                  <th scope="col">Protein</th>
                  <th scope="col">Carbs</th>
                  <th scope="col">Fat</th>
                </tr>
              </thead>
              <tbody>
                <tr className="table-target">
                  <th scope="row">Target</th>
                  <td>{fmtKcal(t.kcal)}</td>
                  <td>{fmtGrams(t.protein)} g</td>
                  <td>{fmtGrams(t.carbs)} g</td>
                  <td>{fmtGrams(t.fat)} g</td>
                </tr>
                {weeks.map((w) => (
                  <tr key={w.week}>
                    <th scope="row">
                      {formatShort(w.week)}
                      <span className="table-sub">{w.days} {w.days === 1 ? 'day' : 'days'}</span>
                    </th>
                    <td>{fmtKcal(w.kcal)}</td>
                    <td>{fmtGrams(w.protein)} g<Mark v={w.protein} goal={t.protein} /></td>
                    <td>{fmtGrams(w.carbs)} g<Mark v={w.carbs} goal={t.carbs} /></td>
                    <td>{fmtGrams(w.fat)} g<Mark v={w.fat} goal={t.fat} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Weekly averages appear once you log food.</p>
        )}
      </section>
    </div>
  )
}

/** Marks a macro average that's more than 10 % under or over its target (an arrow, not a colour). */
function Mark({ v, goal }: { v: number; goal: number }) {
  if (goal <= 0 || (v >= goal * 0.9 && v <= goal * 1.1)) return <span className="mark" />
  const under = v < goal
  return (
    <span className="mark" title={under ? 'Under target' : 'Over target'}>
      {under ? '↓' : '↑'}
      <span className="visually-hidden">{under ? ' under target' : ' over target'}</span>
    </span>
  )
}

type TipProps = { active?: boolean; payload?: { payload: Record<string, number | string | null> }[] }

function WeightTip({ active, payload }: TipProps) {
  const p = active && payload?.[0]?.payload
  if (!p) return null
  return (
    <div className="tip">
      <strong>{formatShort(p.day as string)}</strong>
      <span>{numText(p.kg as number)} kg</span>
      <span>7-day avg {numText(Math.round((p.avgKg as number) * 10) / 10)} kg</span>
    </div>
  )
}

function KcalTip({ active, payload }: TipProps) {
  const p = active && payload?.[0]?.payload
  if (!p) return null
  return (
    <div className="tip">
      <strong>{formatShort(p.day as string)}</strong>
      <span>{p.kcal == null ? 'Nothing logged' : `${fmtKcal(p.kcal as number)} kcal`}</span>
      <span>Budget {fmtKcal(p.budget as number)}</span>
    </div>
  )
}
