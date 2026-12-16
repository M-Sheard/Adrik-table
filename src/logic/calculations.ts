import { isDomainSpellId } from '../data/spellLibrary.ts'
import type { Ability, CharacterState, Equipment, Spell, SpellSlots } from '../types.ts'
import { SKILLS, SPELL_SLOT_LEVELS, emptySpellSlots } from '../types.ts'

export function abilityModifier(score: number): number {
  return Math.floor((Number(score) - 10) / 2)
}

/** 2014 PHB proficiency bonus. */
export function proficiencyBonus(level: number): number {
  const lvl = Math.max(1, Math.min(20, Math.floor(Number(level) || 1)))
  return 2 + Math.floor((lvl - 1) / 4)
}

export function formatMod(n: number): string {
  return n >= 0 ? `+${n}` : String(n)
}

export function effectiveAbilityMod(state: CharacterState, ability: Ability): number {
  if (state.overrides.abilityMods[ability] && state.abilityModOverrides[ability] != null) {
    return state.abilityModOverrides[ability]
  }
  return abilityModifier(state.abilities[ability])
}

export function effectiveProficiency(state: CharacterState): number {
  if (state.overrides.proficiency && state.proficiencyOverride != null) {
    return state.proficiencyOverride
  }
  return proficiencyBonus(state.identity.level)
}

export function calculatedSpellSaveDc(state: CharacterState): number {
  return 8 + effectiveProficiency(state) + effectiveAbilityMod(state, 'wis')
}

export function calculatedSpellAttack(state: CharacterState): number {
  return effectiveProficiency(state) + effectiveAbilityMod(state, 'wis')
}

export function effectiveSpellSaveDc(state: CharacterState): number {
  if (state.overrides.spellSaveDc && state.spellSaveDcOverride != null) {
    return state.spellSaveDcOverride
  }
  return calculatedSpellSaveDc(state)
}

export function effectiveSpellAttack(state: CharacterState): number {
  if (state.overrides.spellAttack && state.spellAttackOverride != null) {
    return state.spellAttackOverride
  }
  return calculatedSpellAttack(state)
}

export function calculatedInitiative(state: CharacterState): number {
  return effectiveAbilityMod(state, 'dex')
}

export function effectiveInitiative(state: CharacterState): number {
  if (state.overrides.initiative && state.initiativeOverride != null) {
    return state.initiativeOverride
  }
  return calculatedInitiative(state)
}

export function preparedSpellLimit(state: CharacterState): number {
  return Math.max(1, state.identity.level + effectiveAbilityMod(state, 'wis'))
}

export function preparedSpellCountFromList(spells: Spell[]): number {
  return spells.filter((s) => s.kind === 'prepared' && s.prepared && s.level > 0).length
}

export function preparedSpellCount(state: CharacterState): number {
  if (Array.isArray(state.preparedSpellIds)) {
    return state.preparedSpellIds.filter((id) => !isDomainSpellId(id)).length
  }
  return preparedSpellCountFromList(state.spells)
}

export function passivePerception(state: CharacterState): number {
  return 10 + skillBonus(state, 'perception')
}

export function savingThrowBonus(state: CharacterState, ability: Ability): number {
  const mod = effectiveAbilityMod(state, ability)
  const prof = state.savingThrowProficiency[ability] ? effectiveProficiency(state) : 0
  return mod + prof
}

export function skillBonus(state: CharacterState, skillId: string): number {
  const skill = SKILLS.find((s) => s.id === skillId)
  if (!skill) return 0
  const mod = effectiveAbilityMod(state, skill.ability)
  const prof = state.skillProficiency[skillId] ? effectiveProficiency(state) : 0
  return mod + prof
}

/**
 * Breastplate (medium armour): 14 + Dex modifier, maximum +2.
 * A negative Dexterity modifier applies; there is no floor at 0.
 */
export function breastplateDexContribution(dexMod: number): number {
  return Math.min(2, dexMod)
}

export function calculatedEquipmentAc(equipment: Equipment[], dexMod: number): {
  total: number
  breakdown: string[]
} {
  const breakdown: string[] = []
  let total = 10 + dexMod
  breakdown.push(`Unarmoured 10 ${formatMod(dexMod)}`)

  const armor = equipment.find((e) => e.category === 'armor' && e.equipped)
  const shield = equipment.find((e) => e.category === 'shield' && e.equipped)

  if (armor) {
    const name = armor.name.toLowerCase()
    if (name.includes('breastplate') || name.includes('dragonguard')) {
      const dexPart = breastplateDexContribution(dexMod)
      total = 14 + dexPart + (armor.magicalBonus || 0)
      breakdown.length = 0
      breakdown.push('Breastplate 14')
      breakdown.push(`Dexterity ${formatMod(dexPart)} (medium armour, max +2)`)
      if (armor.magicalBonus) {
        breakdown.push(`Magical bonus ${formatMod(armor.magicalBonus)}`)
      }
    } else {
      total = 10 + dexMod + (armor.magicalBonus || 0)
      breakdown.push(`${armor.name} magical ${formatMod(armor.magicalBonus || 0)}`)
    }
  }

  if (shield) {
    const shieldBonus = 2 + (shield.magicalBonus || 0)
    total += shieldBonus
    breakdown.push(`Shield ${formatMod(shieldBonus)}`)
  }

  return { total, breakdown }
}

export function lightbringerAttackBonus(state: CharacterState): number {
  return effectiveAbilityMod(state, 'str') + effectiveProficiency(state) + 1
}

export function lightbringerDamageBonus(state: CharacterState): number {
  return effectiveAbilityMod(state, 'str') + 1
}

export function dwarfBaseSpeed(): number {
  return 25
}

export function baseSpeedForRace(race: string): number {
  const key = race.toLowerCase()
  if (key.includes('dwarf') || key.includes('halfling') || key.includes('gnome')) return 25
  return 30
}

export function calculatedSpeed(state: CharacterState): number {
  const boots = state.equipment.find(
    (e) => e.equipped && e.name.toLowerCase().includes('striding'),
  )
  const base = baseSpeedForRace(state.identity.race)
  if (boots) return Math.max(30, base)
  return base
}

export function effectiveSpeed(state: CharacterState): number {
  if (state.overrides.speed) return state.speed
  return calculatedSpeed(state)
}

export function effectiveAc(state: CharacterState): number {
  if (state.overrides.ac) return state.ac
  return calculatedEquipmentAc(state.equipment, effectiveAbilityMod(state, 'dex')).total
}

export function concentrationSaveDc(damage: number): number {
  return Math.max(10, Math.floor(Math.max(0, damage) / 2))
}

export function attunedCount(equipment: Equipment[]): number {
  return equipment.filter((item) => item.attuned).length
}

/** 2014 cleric spell slots by class level. */
const CLERIC_SLOTS: Record<number, number[]> = {
  1: [2],
  2: [3],
  3: [4, 2],
  4: [4, 3],
  5: [4, 3, 2],
  6: [4, 3, 3],
  7: [4, 3, 3, 1],
  8: [4, 3, 3, 2],
  9: [4, 3, 3, 3, 1],
  10: [4, 3, 3, 3, 2],
  11: [4, 3, 3, 3, 2, 1],
  12: [4, 3, 3, 3, 2, 1],
  13: [4, 3, 3, 3, 2, 1, 1],
  14: [4, 3, 3, 3, 2, 1, 1],
  15: [4, 3, 3, 3, 2, 1, 1, 1],
  16: [4, 3, 3, 3, 2, 1, 1, 1],
  17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
  19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
  20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
}

export function clericSpellSlotsForLevel(level: number): SpellSlots {
  const lvl = Math.max(1, Math.min(20, Math.floor(level) || 1))
  const row = CLERIC_SLOTS[lvl] ?? CLERIC_SLOTS[5]
  const slots = emptySpellSlots()
  SPELL_SLOT_LEVELS.forEach((slotLevel, index) => {
    const max = row[index] ?? 0
    slots[slotLevel] = { max, used: 0 }
  })
  return slots
}

export function mergeSpellSlotMaxes(current: SpellSlots, nextMaxes: SpellSlots): SpellSlots {
  const merged = emptySpellSlots()
  for (const level of SPELL_SLOT_LEVELS) {
    const max = nextMaxes[level].max
    merged[level] = { max, used: Math.min(max, current[level]?.used ?? 0) }
  }
  return merged
}

export function channelDivinityMax(level: number): number {
  if (level >= 18) return 3
  if (level >= 6) return 2
  if (level >= 2) return 1
  return 0
}

export function wardingFlareMax(wisMod: number): number {
  return Math.max(1, wisMod)
}

export function clericCantripsKnown(level: number): number {
  if (level >= 10) return 5
  if (level >= 4) return 4
  return 3
}

export function destroyUndeadCr(level: number): string {
  if (level >= 17) return '4'
  if (level >= 14) return '3'
  if (level >= 11) return '2'
  if (level >= 8) return '1'
  if (level >= 5) return '1/2'
  return '—'
}

export function hasAsiAtLevel(level: number): boolean {
  return level === 4 || level === 8 || level === 12 || level === 16 || level === 19
}

export function hillDwarfHpOnLevelUp(conMod: number, rolled: number): number {
  return Math.max(1, rolled + conMod + 1)
}

export function averageClericHitDie(): number {
  return 5
}

/** Effective max HP after exhaustion level 4 (2014: HP maximum halved). */
export function effectiveMaxHp(state: CharacterState): number {
  if (state.exhaustion >= 4) return Math.floor(state.maxHp / 2)
  return state.maxHp
}
