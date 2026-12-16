import type { CharacterState, LevelRecord, SpellSlots } from '../types.ts'
import {
  channelDivinityMax,
  clericCantripsKnown,
  clericSpellSlotsForLevel,
  destroyUndeadCr,
  effectiveAbilityMod,
  hasAsiAtLevel,
  hillDwarfHpOnLevelUp,
  averageClericHitDie,
  mergeSpellSlotMaxes,
  preparedSpellLimit,
  wardingFlareMax,
} from './calculations.ts'
import { hitDieForClass, isCleric, isLightDomain } from './identity.ts'

/** 2014 PHB experience points needed to reach each level. */
export const XP_FOR_LEVEL: Record<number, number> = {
  1: 0,
  2: 300,
  3: 900,
  4: 2700,
  5: 6500,
  6: 14000,
  7: 23000,
  8: 34000,
  9: 48000,
  10: 64000,
  11: 85000,
  12: 100000,
  13: 120000,
  14: 140000,
  15: 165000,
  16: 195000,
  17: 225000,
  18: 265000,
  19: 305000,
  20: 355000,
}

export function xpToNextLevel(level: number): number | null {
  if (level >= 20) return null
  return XP_FOR_LEVEL[level + 1] ?? null
}

export function featuresGainedAtLevel(level: number): string[] {
  const items: string[] = []
  if (level === 2) items.push('Channel Divinity (1/rest), Turn Undead, Radiance of the Dawn')
  if (level === 3) items.push('2nd-level spells')
  if (level === 4) items.push('Ability Score Improvement, 4th cantrip')
  if (level === 5) items.push('3rd-level spells, Destroy Undead (CR 1/2)')
  if (level === 6) items.push('Channel Divinity (2/rest), Improved Warding Flare')
  if (level === 7) items.push('4th-level spells')
  if (level === 8) items.push('Ability Score Improvement, Destroy Undead (CR 1), Potent Spellcasting')
  if (level === 9) items.push('5th-level spells')
  if (level === 10) items.push('Divine Intervention, 5th cantrip')
  if (level === 11) items.push('6th-level spells, Destroy Undead (CR 2)')
  if (level === 12) items.push('Ability Score Improvement')
  if (level === 13) items.push('7th-level spells')
  if (level === 14) items.push('Destroy Undead (CR 3)')
  if (level === 15) items.push('8th-level spells')
  if (level === 16) items.push('Ability Score Improvement')
  if (level === 17) items.push('9th-level spells, Destroy Undead (CR 4), Corona of Light')
  if (level === 18) items.push('Channel Divinity (3/rest)')
  if (level === 19) items.push('Ability Score Improvement')
  if (level === 20) items.push('Divine Intervention improvement')
  return items
}

export type LevelUpPreview = {
  from: number
  to: number
  spellSlots: SpellSlots
  hitDiceMax: number
  hitDie: number
  channelMax: number
  flareMax: number
  preparedLimit: number
  cantrips: number
  destroyUndead: string
  asi: boolean
  features: string[]
  hpAverage: number
  hpFormula: string
  automatedClass: 'cleric' | 'manual'
}

export function previewLevelUp(state: CharacterState, toLevel?: number): LevelUpPreview | null {
  const from = state.identity.level
  const to = toLevel ?? from + 1
  if (to <= from || to > 20) return null
  const conMod = effectiveAbilityMod(state, 'con')
  const wisMod = effectiveAbilityMod(state, 'wis')
  const hitDie = state.hitDice.die || hitDieForClass(state.identity.className)
  const hillDwarf = state.identity.race.toLowerCase().includes('hill dwarf')
  if (!isCleric(state)) {
    const averageDie = Math.floor(hitDie / 2) + 1
    return {
      from,
      to,
      spellSlots: state.spellSlots,
      hitDiceMax: to,
      hitDie,
      channelMax: state.channelDivinity.max,
      flareMax: state.wardingFlare.max,
      preparedLimit: 0,
      cantrips: 0,
      destroyUndead: '—',
      asi: hasAsiAtLevel(to),
      features: [
        'This class is not automated. Enter HP gained and any features yourself.',
        ...(hasAsiAtLevel(to) ? ['Ability Score Improvement (record what you took)'] : []),
      ],
      hpAverage: Math.max(1, averageDie + conMod + (hillDwarf ? 1 : 0)),
      hpFormula: `1d${hitDie} ${conMod >= 0 ? '+' : ''}${conMod}${hillDwarf ? ' + 1 (Hill Dwarf)' : ''} — enter the result`,
      automatedClass: 'manual',
    }
  }
  return {
    from,
    to,
    spellSlots: clericSpellSlotsForLevel(to),
    hitDiceMax: to,
    hitDie,
    channelMax: channelDivinityMax(to),
    flareMax: isLightDomain(state) ? wardingFlareMax(wisMod) : state.wardingFlare.max,
    preparedLimit: to + wisMod,
    cantrips: clericCantripsKnown(to),
    destroyUndead: destroyUndeadCr(to),
    asi: hasAsiAtLevel(to),
    features: isLightDomain(state)
      ? featuresGainedAtLevel(to)
      : featuresGainedAtLevel(to).filter((item) => !item.includes('Warding Flare') && !item.includes('Radiance') && !item.includes('Corona')),
    hpAverage: hillDwarf
      ? hillDwarfHpOnLevelUp(conMod, averageClericHitDie())
      : Math.max(1, averageClericHitDie() + conMod),
    hpFormula: hillDwarf
      ? `1d8 ${conMod >= 0 ? '+' : ''}${conMod} + 1 (Hill Dwarf)`
      : `1d8 ${conMod >= 0 ? '+' : ''}${conMod}`,
    automatedClass: 'cleric',
  }
}

export type LevelUpApply = {
  hpGained: number
  asiNotes: string
  notes: string
  date: string
}

export function applyLevelUp(state: CharacterState, apply: LevelUpApply): CharacterState {
  const preview = previewLevelUp(state)
  if (!preview) return state
  const hpGained = Math.max(0, Math.floor(apply.hpGained))
  const maxHp = state.maxHp + hpGained
  const record: LevelRecord = {
    level: preview.to,
    date: apply.date,
    hpGained,
    notes: apply.notes,
    asi: apply.asiNotes,
    features: preview.features.join('; '),
  }
  const next: CharacterState = {
    ...state,
    identity: { ...state.identity, level: preview.to },
    maxHp,
    currentHp: Math.min(maxHp, state.currentHp + hpGained),
    hitDice: { ...state.hitDice, die: preview.hitDie, max: preview.hitDiceMax },
    progression: {
      ...state.progression,
      history: [...state.progression.history, record],
    },
  }
  if (preview.automatedClass === 'cleric') {
    next.spellSlots = mergeSpellSlotMaxes(state.spellSlots, preview.spellSlots)
    next.channelDivinity = {
      max: preview.channelMax,
      used: Math.min(state.channelDivinity.used, preview.channelMax),
    }
    next.wardingFlare = {
      max: preview.flareMax,
      used: Math.min(state.wardingFlare.used, preview.flareMax),
    }
  }
  return next
}

export function preparedLimitForLevel(level: number, wisMod: number): number {
  return Math.max(1, level + wisMod)
}

export { preparedSpellLimit }
