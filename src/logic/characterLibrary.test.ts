import { describe, expect, it } from 'vitest'
import { createBlankCharacter, createDefaultAdrik } from '../data/defaults.ts'
import { domainSpellIdsForLevel } from '../data/spellLibrary.ts'
import { hitDieForClass } from './identity.ts'
import { domainSpells } from './spellbook.ts'
import { calculatedSpeed } from './calculations.ts'
import { ADRIK_LOCAL_ID, LIBRARY_FORMAT, type LocalCharacterLibrary } from '../types.ts'
import { toBackup } from './validate.ts'
import {
  activeCharacterState,
  archiveCharacter,
  deleteCharacter,
  duplicateCharacter,
  libraryFromLegacyPayload,
  replaceActiveState,
  selectCharacter,
  unwrapCharacter,
  wrapCharacter,
} from './characterLibrary.ts'

describe('Adrik sheet invariants (must survive any later refactor)', () => {
  const adrik = createDefaultAdrik()

  it('keeps confirmed identity and combat numbers', () => {
    expect(adrik.identity.name).toBe('Adrik Frostbeard')
    expect(adrik.identity.race).toBe('Hill Dwarf')
    expect(adrik.identity.className).toBe('Cleric')
    expect(adrik.identity.subclass).toBe('Light Domain')
    expect(adrik.identity.level).toBe(5)
    expect(adrik.maxHp).toBe(38)
    expect(adrik.currentHp).toBe(38)
    expect(adrik.ac).toBe(18)
    expect(adrik.overrides.ac).toBe(true)
    expect(adrik.abilities.wis).toBe(18)
    expect(adrik.spellSlots[1].max).toBe(4)
    expect(adrik.spellSlots[2].max).toBe(3)
    expect(adrik.spellSlots[3].max).toBe(2)
  })

  it('does not put Adrik’s gear or Light Domain spells on a new fighter', () => {
    const bram = createBlankCharacter({
      name: 'Bram Stout',
      race: 'Human',
      className: 'Fighter',
      subclass: 'Champion',
      level: 3,
    })
    expect(bram.equipment).toEqual([])
    expect(bram.spells).toEqual([])
    expect(bram.knownCantripIds).toEqual([])
    expect(bram.wardingFlare.max).toBe(0)
    expect(bram.hitDice.die).toBe(10)
    expect(hitDieForClass('Fighter')).toBe(10)
    expect(domainSpells(bram)).toEqual([])
    expect(calculatedSpeed(bram)).toBe(30)
    expect(calculatedSpeed(createDefaultAdrik())).toBe(30)
    expect(createDefaultAdrik().overrides.speed).toBe(true)
  })

  it('keeps cantrips unconfirmed-fourth and domain spells separate', () => {
    expect(adrik.knownCantripIds).toEqual(['light', 'sacred-flame', 'thaumaturgy'])
    expect(adrik.preparedSpellIds).toEqual([])
    expect(domainSpellIdsForLevel(5)).toHaveLength(6)
  })
})

describe('character library envelope (not yet written to localStorage)', () => {
  it('wraps CharacterState without changing sheet fields', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 22
    adrik.preparedSpellIds = ['bless']
    const record = wrapCharacter(adrik, { id: ADRIK_LOCAL_ID })
    expect(record.id).toBe(ADRIK_LOCAL_ID)
    expect(record.ownerUserId).toBeNull()
    expect(record.ruleset).toBe('dnd-5e-2014')
    expect(record.archived).toBe(false)
    expect(unwrapCharacter(record).currentHp).toBe(22)
    expect(unwrapCharacter(record).preparedSpellIds).toEqual(['bless'])
    expect(unwrapCharacter(record).identity.name).toBe('Adrik Frostbeard')
  })

  it('snapshots CharacterState so later edits of the original object do not leak', () => {
    const adrik = createDefaultAdrik()
    const record = wrapCharacter(adrik, { id: ADRIK_LOCAL_ID })
    adrik.currentHp = 1
    adrik.identity.name = 'Changed'
    expect(record.state.currentHp).toBe(38)
    expect(record.state.identity.name).toBe('Adrik Frostbeard')
  })

  it('migrates a current single-character backup into a one-character library', () => {
    const backup = toBackup(createDefaultAdrik(), '2026-12-16T00:00:00.000Z')
    const { library, fromLegacy } = libraryFromLegacyPayload(backup)
    expect(fromLegacy).toBe(true)
    expect(library.format).toBe(LIBRARY_FORMAT)
    expect(library.characters).toHaveLength(1)
    expect(library.activeCharacterId).toBe(ADRIK_LOCAL_ID)
    const state = activeCharacterState(library)
    expect(state?.identity.name).toBe('Adrik Frostbeard')
    expect(state?.ac).toBe(18)
    expect(state?.knownCantripIds).toContain('light')
  })

  it('does not write localStorage while wrapping', () => {
    localStorage.clear()
    wrapCharacter(createDefaultAdrik(), { id: ADRIK_LOCAL_ID })
    libraryFromLegacyPayload(toBackup(createDefaultAdrik(), '2026-12-16T00:00:00.000Z'))
    expect(localStorage.length).toBe(0)
  })

  it('duplicates, archives, and isolates HP between characters', () => {
    const adrik = wrapCharacter(createDefaultAdrik(), { id: ADRIK_LOCAL_ID })
    let library: LocalCharacterLibrary = {
      format: LIBRARY_FORMAT,
      formatVersion: 1,
      activeCharacterId: ADRIK_LOCAL_ID,
      characters: [adrik],
    }
    const duplicated = duplicateCharacter(library, ADRIK_LOCAL_ID)
    expect(duplicated.ok).toBe(true)
    if (!duplicated.ok) return
    library = duplicated.library
    expect(library.characters).toHaveLength(2)
    const copyId = library.activeCharacterId
    expect(copyId).not.toBe(ADRIK_LOCAL_ID)
    library = replaceActiveState(library, { ...createDefaultAdrik(), currentHp: 7 })
    expect(library.characters.find((c) => c.id === copyId)?.state.currentHp).toBe(7)
    expect(library.characters.find((c) => c.id === ADRIK_LOCAL_ID)?.state.currentHp).toBe(38)
    const archived = archiveCharacter(library, copyId)
    expect(archived.ok).toBe(true)
    if (!archived.ok) return
    expect(archived.library.activeCharacterId).toBe(ADRIK_LOCAL_ID)
    expect(selectCharacter(archived.library, copyId).ok).toBe(false)
    expect(deleteCharacter(archived.library, ADRIK_LOCAL_ID).ok).toBe(true)
    expect(deleteCharacter({ ...library, characters: [adrik] }, ADRIK_LOCAL_ID).ok).toBe(false)
  })

  it('updating one wrapped character does not clone or clobber a second record', () => {
    const adrik = wrapCharacter(createDefaultAdrik(), { id: ADRIK_LOCAL_ID })
    const otherState = createDefaultAdrik()
    otherState.identity = { ...otherState.identity, name: 'Other' }
    otherState.currentHp = 10
    const other = wrapCharacter(otherState, { id: 'local-other' })
    let library: LocalCharacterLibrary = {
      format: LIBRARY_FORMAT,
      formatVersion: 1,
      activeCharacterId: ADRIK_LOCAL_ID,
      characters: [adrik, other],
    }
    const nextAdrik = { ...createDefaultAdrik(), currentHp: 5 }
    library = replaceActiveState(library, nextAdrik)
    expect(library.characters.find((c) => c.id === ADRIK_LOCAL_ID)?.state.currentHp).toBe(5)
    expect(library.characters.find((c) => c.id === 'local-other')?.state.currentHp).toBe(10)
    expect(library.characters.find((c) => c.id === 'local-other')?.state.identity.name).toBe('Other')
  })
})
