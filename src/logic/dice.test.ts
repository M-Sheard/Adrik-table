import { describe, expect, it } from 'vitest'
import { interpretDeathSave, rollD20, rollDie, rollFormula, rollWithBonus } from './dice.ts'

function seq(values: number[]): () => number {
  let i = 0
  return () => {
    const v = values[i] ?? values[values.length - 1]
    i += 1
    return v
  }
}

describe('dice', () => {
  it('rolls a die in 1..sides', () => {
    expect(rollDie(8, () => 0)).toBe(1)
    expect(rollDie(8, () => 0.999)).toBe(8)
  })

  it('advantage takes the higher d20', () => {
    const { rolls, result } = rollD20('advantage', seq([0.0, 0.9]))
    expect(rolls).toEqual([1, 19])
    expect(result).toBe(19)
  })

  it('disadvantage takes the lower d20', () => {
    const { result } = rollD20('disadvantage', seq([0.0, 0.9]))
    expect(result).toBe(1)
  })

  it('adds a modifier to a check', () => {
    const roll = rollWithBonus(4, 'normal', () => 0.5, 'Wisdom')
    expect(roll.total).toBe(11 + 4)
  })

  it('rolls hit dice formulas', () => {
    const roll = rollFormula(1, 8, 2, () => 0.5)
    expect(roll.total).toBe(5 + 2)
  })
})

describe('death save interpretation', () => {
  it('treats 1 as two failures and 20 as a revive', () => {
    expect(interpretDeathSave([1], 1).kind).toBe('critical-failure')
    expect(interpretDeathSave([20], 20).kind).toBe('critical-success')
    expect(interpretDeathSave([10], 10).kind).toBe('success')
    expect(interpretDeathSave([9], 9).kind).toBe('failure')
  })
})
