import {
  domainSpellIdsForLevel,
  isDomainSpellId,
  resolveSpell,
} from '../data/spellLibrary.ts'
import type { CharacterState } from '../types.ts'
import { clericCantripsKnown, preparedSpellLimit } from './calculations.ts'
import { isCleric, isLightDomain } from './identity.ts'

export function ordinaryPreparedIds(state: CharacterState): string[] {
  return (state.preparedSpellIds ?? []).filter((id) => {
    const spell = resolveSpell(state, id)
    if (!spell || spell.level <= 0) return false
    return !isDomainSpellId(id)
  })
}

export function preparedCount(state: CharacterState): number {
  return ordinaryPreparedIds(state).length
}

export function cantripCount(state: CharacterState): number {
  return (state.knownCantripIds ?? []).filter((id) => {
    const spell = resolveSpell(state, id)
    return spell?.level === 0
  }).length
}

export function cantripLimit(state: CharacterState): number {
  if (!isCleric(state)) return Number.MAX_SAFE_INTEGER
  return clericCantripsKnown(state.identity.level)
}

export type PrepareResult =
  | { ok: true; preparedSpellIds: string[] }
  | { ok: false; reason: string; preparedSpellIds: string[] }

export function togglePrepared(state: CharacterState, spellId: string): PrepareResult {
  const spell = resolveSpell(state, spellId)
  const current = ordinaryPreparedIds(state)
  if (!spell) {
    return { ok: false, reason: 'That spell is not in the library.', preparedSpellIds: current }
  }
  if (spell.level === 0) {
    return { ok: false, reason: 'Cantrips are chosen separately and do not use preparation slots.', preparedSpellIds: current }
  }
  if (isDomainSpellId(spellId)) {
    return { ok: false, reason: 'Light Domain spells are always prepared and do not use these slots.', preparedSpellIds: current }
  }
  if (current.includes(spellId)) {
    return { ok: true, preparedSpellIds: current.filter((id) => id !== spellId) }
  }
  const limit = preparedSpellLimit(state)
  if (current.length >= limit) {
    return {
      ok: false,
      reason: `${state.identity.name} can prepare ${limit} cleric spells (level + Wisdom modifier). Deselect one first. Domain spells do not count.`,
      preparedSpellIds: current,
    }
  }
  return { ok: true, preparedSpellIds: [...current, spellId] }
}

export type CantripResult =
  | { ok: true; knownCantripIds: string[] }
  | { ok: false; reason: string; knownCantripIds: string[] }

export function toggleCantrip(state: CharacterState, spellId: string): CantripResult {
  const spell = resolveSpell(state, spellId)
  const current = [...(state.knownCantripIds ?? [])]
  if (!spell || spell.level !== 0) {
    return { ok: false, reason: 'Only cantrips can be chosen here.', knownCantripIds: current }
  }
  if (current.includes(spellId)) {
    return { ok: true, knownCantripIds: current.filter((id) => id !== spellId) }
  }
  const limit = cantripLimit(state)
  if (current.length >= limit) {
    return {
      ok: false,
      reason: `A level ${state.identity.level} cleric knows ${limit} cantrips. Deselect one to choose another.`,
      knownCantripIds: current,
    }
  }
  return { ok: true, knownCantripIds: [...current, spellId] }
}

export function domainSpells(state: CharacterState) {
  if (!isLightDomain(state)) return []
  return domainSpellIdsForLevel(state.identity.level)
    .map((id) => resolveSpell(state, id))
    .filter((spell): spell is NonNullable<typeof spell> => Boolean(spell))
}
