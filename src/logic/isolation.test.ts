import { afterEach, describe, expect, it } from 'vitest'
import { createBlankCharacter, createDefaultAdrik } from '../data/defaults.ts'
import { ADRIK_LOCAL_ID } from '../types.ts'
import { parseCharacter } from './validate.ts'
import {
  archiveCharacter,
  createCharacter,
  emptyAdrikLibrary,
  replaceActiveState,
  selectCharacter,
} from './characterLibrary.ts'
import { exportLibraryBackup, inspectBackupText, validateLibraryBackup } from './backup.ts'
import {
  LIBRARY_STORAGE_KEY,
  clearLibraryForTests,
  loadLibrary,
  saveLibrary,
} from './storage.ts'

afterEach(() => {
  clearLibraryForTests()
})

function snapshot(state: ReturnType<typeof createDefaultAdrik>) {
  return {
    name: state.identity.name,
    hp: state.currentHp,
    maxHp: state.maxHp,
    equipment: state.equipment.map((item) => item.id),
    spells: state.spells.map((spell) => spell.id),
    slots: {
      1: { ...state.spellSlots[1] },
      2: { ...state.spellSlots[2] },
      3: { ...state.spellSlots[3] },
    },
    journal: state.journal.storySoFar,
    flare: { ...state.wardingFlare },
    resources: state.customResources.map((item) => ({ id: item.id, used: item.used })),
    progression: state.progression.xp,
  }
}

describe('empty arrays stay empty', () => {
  it('does not give a fighter Adrik’s gear or Light Domain spells on parse', () => {
    const fighter = createBlankCharacter({
      name: 'Kael',
      race: 'Human',
      className: 'Fighter',
      subclass: 'Champion',
      level: 3,
    })
    fighter.equipment = []
    fighter.spells = []
    const errors: string[] = []
    const parsed = parseCharacter(JSON.parse(JSON.stringify(fighter)) as unknown, errors)
    expect(errors).toEqual([])
    expect(parsed?.equipment).toEqual([])
    expect(parsed?.spells).toEqual([])
    expect(parsed?.knownCantripIds).toEqual([])
    expect(parsed?.wardingFlare.max).toBe(0)
    expect(parsed?.identity.name).toBe('Kael')
    expect(parsed?.hitDice.die).toBe(10)
    expect(createDefaultAdrik().equipment.some((item) => item.id === 'lightbringer')).toBe(true)
  })
})

describe('multi-character lifecycle', () => {
  it('keeps Adrik, a fighter, a wizard and a rogue isolated across save, reload, switch and edit', () => {
    let library = emptyAdrikLibrary()
    const drafts = [
      { name: 'Bram', race: 'Human', className: 'Fighter', subclass: 'Champion', level: 3 },
      { name: 'Ilyra', race: 'High Elf', className: 'Wizard', subclass: 'Evocation', level: 2 },
      { name: 'Nix', race: 'Halfling', className: 'Rogue', subclass: 'Thief', level: 4 },
    ]
    for (const draft of drafts) {
      const created = createCharacter(library, draft)
      expect(created.ok).toBe(true)
      if (created.ok) library = created.library
    }
    const ids = Object.fromEntries(library.characters.map((record) => [record.state.identity.name, record.id]))
    expect(new Set(Object.values(ids)).size).toBe(4)

    const fighterState = library.characters.find((record) => record.id === ids.Bram)!.state
    expect(fighterState.equipment).toEqual([])
    expect(fighterState.spells).toEqual([])
    expect(fighterState.hitDice.die).toBe(10)
    expect(library.characters.find((record) => record.id === ids.Ilyra)?.state.hitDice.die).toBe(6)
    expect(library.characters.find((record) => record.id === ids.Nix)?.state.hitDice.die).toBe(8)

    library = replaceActiveState(
      { ...library, activeCharacterId: ids.Bram },
      { ...fighterState, currentHp: 9, journal: { storySoFar: 'Fought a wolf.', sessions: [] } },
    )
    saveLibrary(library)

    let loaded = loadLibrary()
    expect(loaded.corrupt).toBe(false)
    expect(loaded.library.characters).toHaveLength(4)
    expect(loaded.library.characters.find((record) => record.id === ADRIK_LOCAL_ID)?.state.currentHp).toBe(38)
    expect(loaded.library.characters.find((record) => record.id === ids.Bram)?.state.currentHp).toBe(9)
    expect(loaded.library.characters.find((record) => record.id === ids.Bram)?.state.journal.storySoFar).toBe(
      'Fought a wolf.',
    )

    const opened = selectCharacter(loaded.library, ADRIK_LOCAL_ID)
    expect(opened.ok).toBe(true)
    if (!opened.ok) return
    library = replaceActiveState(opened.library, { ...createDefaultAdrik(), currentHp: 22 })
    saveLibrary(library)

    loaded = loadLibrary()
    const adrik = loaded.library.characters.find((record) => record.id === ADRIK_LOCAL_ID)!.state
    const bram = loaded.library.characters.find((record) => record.id === ids.Bram)!.state
    expect(adrik.currentHp).toBe(22)
    expect(adrik.equipment.map((item) => item.id)).toContain('lightbringer')
    expect(bram.currentHp).toBe(9)
    expect(bram.equipment).toEqual([])
    expect(bram.spells).toEqual([])
    expect(snapshot(loaded.library.characters.find((record) => record.id === ids.Ilyra)!.state).hp).toBe(
      loaded.library.characters.find((record) => record.id === ids.Ilyra)!.state.maxHp,
    )

    const archived = archiveCharacter(loaded.library, ids.Nix)
    expect(archived.ok).toBe(true)
    if (!archived.ok) return
    expect(selectCharacter(archived.library, ids.Nix).ok).toBe(false)
    expect(archived.library.characters.find((record) => record.id === ids.Nix)?.state.identity.name).toBe('Nix')
    saveLibrary(archived.library)
    const again = loadLibrary()
    expect(again.library.characters.find((record) => record.id === ids.Nix)?.archived).toBe(true)
    expect(again.library.activeCharacterId).not.toBe(ids.Nix)
  })
})

describe('library backup restore', () => {
  it('restores three characters including an archived one after a clean import', () => {
    let library = emptyAdrikLibrary()
    const created = createCharacter(library, {
      name: 'Bram',
      race: 'Human',
      className: 'Fighter',
      subclass: '',
      level: 3,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    library = created.library
    const other = createCharacter(library, {
      name: 'Ilyra',
      race: 'Elf',
      className: 'Wizard',
      subclass: '',
      level: 2,
    })
    expect(other.ok).toBe(true)
    if (!other.ok) return
    library = other.library
    const ilyraId = library.activeCharacterId
    const archived = archiveCharacter(library, ilyraId)
    expect(archived.ok).toBe(true)
    if (!archived.ok) return
    library = archived.library
    library = replaceActiveState(library, { ...createDefaultAdrik(), currentHp: 17 })
    const text = exportLibraryBackup(library, '2026-12-16T21:00:00.000Z')
    const original = structuredClone(library)

    clearLibraryForTests()
    expect(localStorage.getItem(LIBRARY_STORAGE_KEY)).toBeNull()

    const inspected = inspectBackupText(text)
    expect(inspected.kind).toBe('library')
    if (inspected.kind !== 'library') return
    const validated = validateLibraryBackup(inspected.backup)
    expect(validated.ok).toBe(true)
    if (!validated.ok) return
    saveLibrary(validated.library)
    const restored = loadLibrary()
    expect(restored.library.characters).toHaveLength(3)
    expect(restored.library.characters.find((record) => record.id === ADRIK_LOCAL_ID)?.state.currentHp).toBe(17)
    expect(restored.library.characters.find((record) => record.state.identity.name === 'Ilyra')?.archived).toBe(true)
    expect(restored.library.activeCharacterId).toBe(original.activeCharacterId)
    for (const record of original.characters) {
      const match = restored.library.characters.find((item) => item.id === record.id)
      expect(match?.archived).toBe(record.archived)
      expect(match?.state.identity).toEqual(record.state.identity)
      expect(match?.state.currentHp).toBe(record.state.currentHp)
      expect(match?.state.maxHp).toBe(record.state.maxHp)
      expect(match?.state.equipment.map((item) => item.id)).toEqual(record.state.equipment.map((item) => item.id))
      expect(match?.state.spells.map((item) => item.id)).toEqual(record.state.spells.map((item) => item.id))
      expect(match?.state.spellSlots).toEqual(record.state.spellSlots)
      expect(match?.state.journal).toEqual(record.state.journal)
    }
  })

  it('rejects malformed JSON and duplicate ids without returning a library', () => {
    expect(inspectBackupText('{nope').kind).toBe('invalid')
    const library = emptyAdrikLibrary()
    const broken = {
      ...JSON.parse(exportLibraryBackup(library, 't')),
      characters: [library.characters[0], { ...library.characters[0] }],
    }
    const result = validateLibraryBackup(broken)
    expect(result.ok).toBe(false)
  })
})
