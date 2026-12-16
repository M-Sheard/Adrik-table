import type { CharacterState } from '../types.ts'

export function isCleric(state: CharacterState): boolean {
  return state.identity.className.toLowerCase().includes('cleric')
}

export function isLightDomain(state: CharacterState): boolean {
  return isCleric(state) && state.identity.subclass.toLowerCase().includes('light')
}

const CASTER_NAMES = [
  'cleric',
  'wizard',
  'sorcerer',
  'warlock',
  'bard',
  'druid',
  'paladin',
  'ranger',
]

export function isSpellcaster(state: CharacterState): boolean {
  const className = state.identity.className.toLowerCase()
  return CASTER_NAMES.some((name) => className.includes(name))
}

/** 2014 hit die by class name. Unknown classes use a d8. */
export function hitDieForClass(className: string): number {
  const key = className.trim().toLowerCase()
  if (key.includes('barbarian')) return 12
  if (key.includes('fighter') || key.includes('paladin') || key.includes('ranger')) return 10
  if (key.includes('sorcerer') || key.includes('wizard')) return 6
  return 8
}
