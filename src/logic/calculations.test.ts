import { describe, expect, it } from 'vitest'
import { createDefaultAdrik } from '../data/defaults.ts'
import {
  abilityModifier,
  breastplateDexContribution,
  calculatedEquipmentAc,
  calculatedSpellAttack,
  calculatedSpellSaveDc,
  clericSpellSlotsForLevel,
  formatMod,
  preparedSpellCount,
  preparedSpellLimit,
  proficiencyBonus,
} from './calculations.ts'

describe('ability modifiers', () => {
  it('uses 2014 5e rounding', () => {
    expect(abilityModifier(1)).toBe(-5)
    expect(abilityModifier(8)).toBe(-1)
    expect(abilityModifier(10)).toBe(0)
    expect(abilityModifier(14)).toBe(2)
    expect(abilityModifier(15)).toBe(2)
    expect(abilityModifier(18)).toBe(4)
  })
})

describe('proficiency bonus', () => {
  it('is +3 at level 5', () => {
    expect(proficiencyBonus(5)).toBe(3)
  })
  it('follows 2014 bands', () => {
    expect(proficiencyBonus(1)).toBe(2)
    expect(proficiencyBonus(4)).toBe(2)
    expect(proficiencyBonus(9)).toBe(4)
  })
})

describe('Adrik derived combat math', () => {
  const adrik = createDefaultAdrik()

  it('spell save DC is 15', () => {
    expect(calculatedSpellSaveDc(adrik)).toBe(15)
  })

  it('spell attack is +7', () => {
    expect(calculatedSpellAttack(adrik)).toBe(7)
    expect(formatMod(calculatedSpellAttack(adrik))).toBe('+7')
  })

  it('can prepare nine cleric spells at Wis 18 level 5', () => {
    expect(preparedSpellLimit(adrik)).toBe(9)
  })

  it('starts with no prepared cleric spells selected', () => {
    expect(preparedSpellCount(adrik)).toBe(0)
  })

  it('equipment AC totals 16 while confirmed AC stays 18', () => {
    const dexMod = abilityModifier(adrik.abilities.dex)
    expect(dexMod).toBe(-1)
    expect(breastplateDexContribution(dexMod)).toBe(-1)
    const { total } = calculatedEquipmentAc(adrik.equipment, dexMod)
    expect(total).toBe(16)
    expect(adrik.ac).toBe(18)
    expect(adrik.overrides.ac).toBe(true)
  })
})

describe('cleric spell slot progression', () => {
  it('level 5 is 4/3/2', () => {
    const slots = clericSpellSlotsForLevel(5)
    expect(slots[1].max).toBe(4)
    expect(slots[2].max).toBe(3)
    expect(slots[3].max).toBe(2)
    expect(slots[4].max).toBe(0)
  })

  it('level 7 gains a 4th-level slot', () => {
    expect(clericSpellSlotsForLevel(7)[4].max).toBe(1)
  })
})
