import srd from './srdClericSpells.json'
import type { CharacterState, LibrarySpell } from '../types.ts'

export const SRD_CLERIC_SPELLS = srd as LibrarySpell[]

export const LIGHT_DOMAIN_UNLOCKS: { id: string; minLevel: number }[] = [
  { id: 'burning-hands', minLevel: 1 },
  { id: 'faerie-fire', minLevel: 1 },
  { id: 'flaming-sphere', minLevel: 3 },
  { id: 'scorching-ray', minLevel: 3 },
  { id: 'daylight', minLevel: 5 },
  { id: 'fireball', minLevel: 5 },
  { id: 'guardian-of-faith', minLevel: 7 },
  { id: 'wall-of-fire', minLevel: 7 },
  { id: 'flame-strike', minLevel: 9 },
  { id: 'scrying', minLevel: 9 },
]

const byId = new Map(SRD_CLERIC_SPELLS.map((spell) => [spell.id, spell]))

export function librarySpellById(id: string, extras: LibrarySpell[] = []): LibrarySpell | undefined {
  return byId.get(id) ?? extras.find((spell) => spell.id === id)
}

export function allLibrarySpells(state: CharacterState): LibrarySpell[] {
  const extras = state.customLibrarySpells ?? []
  const seen = new Set(SRD_CLERIC_SPELLS.map((s) => s.id))
  return [...SRD_CLERIC_SPELLS, ...extras.filter((s) => !seen.has(s.id))]
}

export function resolveSpell(state: CharacterState, id: string): LibrarySpell | undefined {
  return librarySpellById(id, state.customLibrarySpells)
}

export function domainSpellIdsForLevel(level: number): string[] {
  return LIGHT_DOMAIN_UNLOCKS.filter((row) => level >= row.minLevel).map((row) => row.id)
}

export function isDomainSpellId(id: string): boolean {
  return LIGHT_DOMAIN_UNLOCKS.some((row) => row.id === id)
}

export function isDomainUnlocked(id: string, level: number): boolean {
  const row = LIGHT_DOMAIN_UNLOCKS.find((item) => item.id === id)
  return Boolean(row && level >= row.minLevel)
}

export function matchLibraryIdByName(name: string): string | undefined {
  const needle = name.trim().toLowerCase()
  return SRD_CLERIC_SPELLS.find((spell) => spell.name.toLowerCase() === needle)?.id
}

export function emptyLibrarySpell(partial: Partial<LibrarySpell> & Pick<LibrarySpell, 'id' | 'name'>): LibrarySpell {
  return {
    level: 1,
    school: '',
    castingTime: '',
    range: '',
    components: [],
    material: '',
    duration: '',
    concentration: false,
    ritual: false,
    description: '',
    higherLevel: '',
    damageType: '',
    attackType: '',
    savingThrow: '',
    saveEffect: '',
    area: '',
    healAtSlot: {},
    damageAtSlot: {},
    damageAtCharacterLevel: {},
    ...partial,
  }
}

export const SRD_ATTRIBUTION =
  'Spell text from the 2014 D&D 5e System Reference Document (CC-BY-4.0), via the 5e-bits SRD dataset.'
