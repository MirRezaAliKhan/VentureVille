import { describe, expect, it } from 'vitest'
import { currentObjective, lockedPlaces } from '../game/guide'
import type { TycoonGame } from '../types'

function makeGame(over: Partial<TycoonGame['state']> = {}, reports = 0, license = true): TycoonGame {
  const state = {
    spot: null,
    equipment: null,
    stock: 0,
    par_level: 0,
    license: false,
    status: 'active',
    week: 1,
    ...over,
  } as TycoonGame['state']
  const checklist = [
    { id: 'spot', label: 'Rent a spot to sell from', done: !!state.spot, place: 'estates' as const },
    { id: 'equipment', label: 'Buy equipment', done: !!state.equipment, place: 'equipment' as const },
    { id: 'stock', label: 'Buy stock to sell', done: state.stock > 0 || state.par_level > 0, place: 'wholesale' as const },
    ...(license ? [{ id: 'license', label: 'Get a food licence', done: state.license, place: 'office' as const }] : []),
    { id: 'first_week', label: 'Open for your first week', done: reports > 0, place: null },
  ]
  return {
    archetype: { units: 'cups', perishable: true },
    state,
    checklist,
    notebook: [],
    reports: Array.from({ length: reports }, (_, i) => ({ week: i + 1, operating_profit: 100 })),
  } as unknown as TycoonGame
}

describe('campus unlocks and goals', () => {
  it('opens buildings in the order a real setup happens', () => {
    expect([...lockedPlaces(makeGame())].sort()).toEqual(['bank', 'equipment', 'jobs', 'media', 'office', 'wholesale'])
    expect(lockedPlaces(makeGame({ spot: 'hostel' })).has('equipment')).toBe(false)
    const equipped = lockedPlaces(makeGame({ spot: 'hostel', equipment: 'basic' }))
    expect(equipped.has('wholesale')).toBe(false)
    expect(equipped.has('media')).toBe(true)
    expect(lockedPlaces(makeGame({ spot: 'hostel', equipment: 'basic', stock: 10 }, 1)).size).toBe(0)
  })

  it('points at the next unfinished step and explains why', () => {
    const first = currentObjective(makeGame())
    expect(first.target).toBe('estates')
    expect(first.step).toBe(1)
    expect(first.why).toMatch(/rent/i)

    const stock = currentObjective(makeGame({ spot: 'hostel', equipment: 'basic' }))
    expect(stock.target).toBe('wholesale')
    expect(stock.why).toMatch(/stale/)

    const open = currentObjective(makeGame({ spot: 'hostel', equipment: 'basic', stock: 20, license: true }))
    expect(open.target).toBe('stall')
    expect(open.step).toBe(open.steps)
  })
})
