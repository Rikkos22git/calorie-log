import { useState } from 'react'
import type { Food } from '../lib/types'
import { deleteFood, saveFood } from '../lib/actions'
import { fmtGrams, fmtKcal } from '../lib/nutrition'
import { useStore } from '../lib/store'
import { FoodEditor } from '../components/FoodEditor'
import { Confirm, Icon } from '../components/ui'

export function FoodsScreen() {
  const { data, update } = useStore()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Food | 'new' | 'scan' | null>(null)
  const [deleting, setDeleting] = useState<Food | null>(null)
  const q = query.trim().toLowerCase()
  const foods = data.foods.filter((f) => !q || f.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Foods</h1>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => setEditing('scan')}>
            Scan label
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> New food
          </button>
        </div>
      </header>
      {data.foods.length > 0 && (
        <label className="search">
          <Icon name="search" size={18} />
          <input type="search" placeholder="Search your foods" aria-label="Search your foods" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      {foods.length > 0 ? (
        <ul className="list card">
          {foods.map((f) => (
            <li key={f.id}>
              <button type="button" className="list-row" onClick={() => setEditing(f)}>
                <span className="list-main">
                  <span className="list-title">{f.name}</span>
                  <span className="list-sub">
                    per 100 g: P {fmtGrams(f.protein)} · C {fmtGrams(f.carbs)} · F {fmtGrams(f.fat)} g
                    {f.servingName ? ` · ${f.servingName} ${fmtGrams(f.servingGrams!)} g` : ''}
                  </span>
                </span>
                <span className="list-value">{fmtKcal(f.kcal)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{data.foods.length ? 'No food matches that search.' : 'Your saved foods appear here. Add the ones you eat often, from their labels.'}</p>
      )}

      {editing && (
        <FoodEditor
          food={editing === 'new' || editing === 'scan' ? undefined : editing}
          startScanning={editing === 'scan'}
          onClose={() => setEditing(null)}
          onSave={(f) => {
            update((d) => saveFood(d, f))
            setEditing(null)
          }}
          onDelete={
            editing === 'new' || editing === 'scan'
              ? undefined
              : () => {
                  setDeleting(editing)
                  setEditing(null)
                }
          }
        />
      )}
      {deleting && (
        <Confirm
          title="Delete food?"
          message={`Delete ${deleting.name}? Days you already logged it on keep their entries.`}
          action="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            update((d) => deleteFood(d, deleting.id))
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}
