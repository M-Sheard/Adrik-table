import type {
  ActionEconomy,
  CharacterState,
  Concentration,
  CustomResource,
  DeathSaves,
  SpellSlotLevel,
} from '../types.ts'
import {
  EMPTY_ACTION_ECONOMY,
  EMPTY_CONCENTRATION,
  EMPTY_DEATH_SAVES,
  SPELL_SLOT_LEVELS,
} from '../types.ts'
import { effectiveAbilityMod, effectiveMaxHp } from './calculations.ts'
import type { DeathSaveOutcome } from './dice.ts'

export function applyDamage(
  currentHp: number,
  tempHp: number,
  amount: number,
): { currentHp: number; tempHp: number; overflow: number } {
  let remaining = Math.max(0, Math.floor(amount))
  let temp = Math.max(0, tempHp)
  let current = Math.max(0, currentHp)
  if (temp > 0 && remaining > 0) {
    const absorbed = Math.min(temp, remaining)
    temp -= absorbed
    remaining -= absorbed
  }
  const fromHp = Math.min(current, remaining)
  current = current - fromHp
  remaining -= fromHp
  return { currentHp: current, tempHp: temp, overflow: remaining }
}

export function applyHeal(currentHp: number, maxHp: number, amount: number): number {
  const heal = Math.max(0, Math.floor(amount))
  const max = Math.max(1, maxHp)
  return Math.min(max, Math.max(0, currentHp) + heal)
}

export function setTempHp(amount: number): number {
  return Math.max(0, Math.floor(amount))
}

/** 2014: temporary hit points do not stack. Choose keep or replace when some already exist. */
export type TempHpChoice = 'keep' | 'replace'

export function needsTempHpChoice(current: number): boolean {
  return Math.max(0, Math.floor(current)) > 0
}

export function applyTempHp(current: number, incoming: number, choice: TempHpChoice = 'replace'): number {
  const next = Math.max(0, Math.floor(incoming))
  const now = Math.max(0, Math.floor(current))
  if (now <= 0) return next
  return choice === 'keep' ? now : next
}

export function spendSpellSlot(
  slots: CharacterState['spellSlots'],
  level: SpellSlotLevel,
): CharacterState['spellSlots'] {
  const row = slots[level]
  const used = Math.min(row.max, row.used + 1)
  return { ...slots, [level]: { ...row, used } }
}

export function restoreSpellSlot(
  slots: CharacterState['spellSlots'],
  level: SpellSlotLevel,
): CharacterState['spellSlots'] {
  const row = slots[level]
  const used = Math.max(0, row.used - 1)
  return { ...slots, [level]: { ...row, used } }
}

export function remainingSlots(
  slots: CharacterState['spellSlots'],
  level: SpellSlotLevel,
): number {
  const row = slots[level]
  return Math.max(0, row.max - row.used)
}

export function restoreAllSpellSlots(
  slots: CharacterState['spellSlots'],
): CharacterState['spellSlots'] {
  const next = { ...slots }
  for (const level of SPELL_SLOT_LEVELS) {
    next[level] = { ...slots[level], used: 0 }
  }
  return next
}

export function clampUses(used: number, max: number): number {
  return Math.min(Math.max(0, used), Math.max(0, max))
}

export function spendUse(used: number, max: number): number {
  return clampUses(used + 1, max)
}

export function restoreUse(used: number): number {
  return Math.max(0, used - 1)
}

/** 2014 long rest: regain half of total Hit Dice (minimum 1). */
export function hitDiceRestoredOnLongRest(max: number): number {
  return Math.max(1, Math.floor(max / 2))
}

export function hitDieHealing(roll: number, conMod: number): number {
  return Math.max(0, Math.floor(roll) + conMod)
}

export function applyHitDieHeal(state: CharacterState, roll: number): CharacterState {
  if (state.hitDice.used >= state.hitDice.max) return state
  const heal = hitDieHealing(roll, effectiveAbilityMod(state, 'con'))
  const maxHp = effectiveMaxHp(state)
  return {
    ...state,
    hitDice: { ...state.hitDice, used: state.hitDice.used + 1 },
    currentHp: applyHeal(state.currentHp, maxHp, heal),
  }
}

export function restoreCustomResources(
  resources: CustomResource[],
  rest: 'short' | 'long',
): CustomResource[] {
  return resources.map((resource) => {
    const onShort = resource.recharge === 'short'
    const onLong = resource.recharge === 'long' || resource.recharge === 'dawn' || resource.recharge === 'short'
    if (rest === 'short' && onShort) return { ...resource, used: 0 }
    if (rest === 'long' && onLong) return { ...resource, used: 0 }
    return resource
  })
}

export function applyShortRest(state: CharacterState): CharacterState {
  return {
    ...state,
    channelDivinity: { ...state.channelDivinity, used: 0 },
    customResources: restoreCustomResources(state.customResources, 'short'),
  }
}

export function applyLongRest(
  state: CharacterState,
  restoreHpToMax: boolean,
  endConcentration = false,
): CharacterState {
  const restoredDice = hitDiceRestoredOnLongRest(state.hitDice.max)
  const cap = effectiveMaxHp(state)
  return {
    ...state,
    currentHp: restoreHpToMax ? cap : Math.min(state.currentHp, cap),
    tempHp: 0,
    spellSlots: restoreAllSpellSlots(state.spellSlots),
    wardingFlare: { ...state.wardingFlare, used: 0 },
    channelDivinity: { ...state.channelDivinity, used: 0 },
    hitDice: {
      ...state.hitDice,
      used: Math.max(0, state.hitDice.used - restoredDice),
    },
    exhaustion: Math.max(0, state.exhaustion - 1),
    deathSaves: EMPTY_DEATH_SAVES,
    actionEconomy: { ...EMPTY_ACTION_ECONOMY },
    customResources: restoreCustomResources(state.customResources, 'long'),
    concentration: endConcentration ? { ...EMPTY_CONCENTRATION } : state.concentration,
  }
}

export function spendHitDie(state: CharacterState): CharacterState {
  if (state.hitDice.used >= state.hitDice.max) return state
  return {
    ...state,
    hitDice: { ...state.hitDice, used: state.hitDice.used + 1 },
  }
}

export function restoreHitDie(state: CharacterState): CharacterState {
  if (state.hitDice.used <= 0) return state
  return {
    ...state,
    hitDice: { ...state.hitDice, used: state.hitDice.used - 1 },
  }
}

export function clampDeathSaves(saves: DeathSaves): DeathSaves {
  const successes = Math.min(3, Math.max(0, saves.successes))
  const failures = Math.min(3, Math.max(0, saves.failures))
  return {
    successes,
    failures,
    stable: successes >= 3 ? true : failures >= 3 ? false : saves.stable && successes < 3,
  }
}

export function applyDeathSave(saves: DeathSaves, outcome: DeathSaveOutcome): DeathSaves {
  if (saves.stable || saves.failures >= 3 || saves.successes >= 3) return clampDeathSaves(saves)
  if (outcome.kind === 'critical-success') {
    return { ...EMPTY_DEATH_SAVES }
  }
  if (outcome.kind === 'critical-failure') {
    return clampDeathSaves({ ...saves, failures: saves.failures + 2, stable: false })
  }
  if (outcome.kind === 'success') {
    return clampDeathSaves({ ...saves, successes: saves.successes + 1 })
  }
  return clampDeathSaves({ ...saves, failures: saves.failures + 1, stable: false })
}

export function applyDeathSaveToCharacter(state: CharacterState, outcome: DeathSaveOutcome): CharacterState {
  if (outcome.kind === 'critical-success') {
    return {
      ...state,
      currentHp: Math.max(1, state.currentHp),
      deathSaves: { ...EMPTY_DEATH_SAVES },
    }
  }
  return {
    ...state,
    deathSaves: applyDeathSave(state.deathSaves, outcome),
  }
}

export type DamageApplyOptions = {
  /** 2014: a critical hit against a creature at 0 HP counts as two failed death saves. */
  critical?: boolean
}

export function applyDamageToCharacter(
  state: CharacterState,
  amount: number,
  options: DamageApplyOptions = {},
): CharacterState {
  const wasAtZero = state.currentHp <= 0
  const next = applyDamage(state.currentHp, state.tempHp, amount)
  let deathSaves = state.deathSaves
  let concentration = state.concentration
  if (wasAtZero && amount > 0 && next.currentHp === 0) {
    const extra = options.critical ? 2 : 1
    deathSaves = clampDeathSaves({ ...deathSaves, failures: deathSaves.failures + extra, stable: false })
  }
  if (!wasAtZero && next.currentHp === 0) {
    deathSaves = { ...EMPTY_DEATH_SAVES }
    if (next.overflow >= state.maxHp) {
      deathSaves = { successes: 0, failures: 3, stable: false }
    }
    if (concentration.active) {
      concentration = { ...EMPTY_CONCENTRATION }
    }
  }
  return {
    ...state,
    currentHp: next.currentHp,
    tempHp: next.tempHp,
    deathSaves,
    concentration,
  }
}

export function applyHealToCharacter(state: CharacterState, amount: number): CharacterState {
  const currentHp = applyHeal(state.currentHp, effectiveMaxHp(state), amount)
  return {
    ...state,
    currentHp,
    deathSaves: currentHp > 0 ? EMPTY_DEATH_SAVES : state.deathSaves,
  }
}

export function startConcentration(
  current: Concentration,
  next: { spellId: string | null; spellName: string; notes?: string },
  replace: boolean,
): Concentration {
  if (current.active && !replace) return current
  return {
    active: true,
    spellId: next.spellId,
    spellName: next.spellName,
    notes: next.notes ?? '',
  }
}

export function dropConcentration(): Concentration {
  return { ...EMPTY_CONCENTRATION }
}

export function beginTurn(state: CharacterState): CharacterState {
  return {
    ...state,
    actionEconomy: { ...EMPTY_ACTION_ECONOMY },
    effects: state.effects.map((effect) => {
      if (effect.remainingTurns == null) return effect
      const remaining = Math.max(0, effect.remainingTurns - 1)
      return { ...effect, remainingTurns: remaining, expired: remaining === 0 }
    }),
  }
}

export function toggleAction(economy: ActionEconomy, key: keyof ActionEconomy): ActionEconomy {
  return { ...economy, [key]: !economy[key] }
}

export function clampExhaustion(level: number): number {
  return Math.min(6, Math.max(0, Math.floor(level)))
}

export function wouldReplaceConcentration(state: CharacterState, spellId: string | null): boolean {
  if (!state.concentration.active) return false
  if (spellId && state.concentration.spellId === spellId) return false
  return true
}
