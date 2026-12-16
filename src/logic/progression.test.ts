import { describe, expect, it } from 'vitest'
import { createBlankCharacter, createDefaultAdrik } from '../data/defaults.ts'
import { applyLevelUp, previewLevelUp, xpToNextLevel } from './progression.ts'

describe('level-up', () => {
  it('does not mutate until applyLevelUp', () => {
    const adrik = createDefaultAdrik()
    const preview = previewLevelUp(adrik)
    expect(preview?.to).toBe(6)
    expect(preview?.spellSlots[3].max).toBe(3)
    expect(preview?.hitDiceMax).toBe(6)
    expect(preview?.preparedLimit).toBe(10)
    expect(adrik.identity.level).toBe(5)
    expect(adrik.spellSlots[3].max).toBe(2)
  })

  it('applies HP, slots, hit dice, and a history record after confirmation values', () => {
    const adrik = createDefaultAdrik()
    const next = applyLevelUp(adrik, {
      hpGained: 8,
      asiNotes: '',
      notes: 'Confirmed',
      date: '2026-12-16',
    })
    expect(next.identity.level).toBe(6)
    expect(next.maxHp).toBe(46)
    expect(next.spellSlots[3].max).toBe(3)
    expect(next.hitDice.max).toBe(6)
    expect(next.channelDivinity.max).toBe(2)
    expect(next.progression.history).toHaveLength(1)
    expect(next.progression.history[0].hpGained).toBe(8)
  })

  it('needs 14000 XP to reach level 6', () => {
    expect(xpToNextLevel(5)).toBe(14000)
  })

  it('does not give a fighter cleric spell slots or Warding Flare', () => {
    const fighter = createBlankCharacter({
      name: 'Bram',
      race: 'Human',
      className: 'Fighter',
      subclass: 'Champion',
      level: 3,
    })
    const preview = previewLevelUp(fighter)
    expect(preview?.automatedClass).toBe('manual')
    expect(preview?.hitDie).toBe(10)
    const next = applyLevelUp(fighter, { hpGained: 7, asiNotes: '', notes: '', date: '2026-12-16' })
    expect(next.identity.level).toBe(4)
    expect(next.hitDice.die).toBe(10)
    expect(next.hitDice.max).toBe(4)
    expect(next.spellSlots[1].max).toBe(0)
    expect(next.wardingFlare.max).toBe(0)
    expect(next.channelDivinity.max).toBe(0)
  })
})
