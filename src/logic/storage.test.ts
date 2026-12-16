import { afterEach, describe, expect, it } from 'vitest'
import { createDefaultAdrik } from '../data/defaults.ts'
import { ADRIK_LOCAL_ID, DATA_VERSION } from '../types.ts'
import { toBackup } from './validate.ts'
import {
  addImportedCharacter,
  createCharacter,
  emptyAdrikLibrary,
  replaceActiveState,
} from './characterLibrary.ts'
import {
  LIBRARY_STORAGE_KEY,
  clearLibraryForTests,
  loadCharacter,
  loadLibrary,
  saveCharacter,
  saveLibrary,
  STORAGE_KEY,
} from './storage.ts'

describe('local persistence', () => {
  afterEach(() => {
    clearLibraryForTests()
  })

  it('round-trips HP changes', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 22
    saveCharacter(adrik)
    const loaded = loadCharacter()
    expect(loaded.corrupt).toBe(false)
    expect(loaded.character.currentHp).toBe(22)
    expect(loaded.character.identity.name).toBe('Adrik Frostbeard')
  })

  it('keeps the live save key and sheet schema version unchanged', () => {
    expect(STORAGE_KEY).toBe('adrik-companion-v1')
    expect(DATA_VERSION).toBe(3)
    expect(createDefaultAdrik().version).toBe(3)
  })

  it('recovers from corrupt JSON without throwing', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    const loaded = loadCharacter()
    expect(loaded.corrupt).toBe(true)
    expect(loaded.character.identity.name).toBe('Adrik Frostbeard')
    expect(loaded.character.currentHp).toBe(38)
  })

  it('migrates the legacy Adrik save into a library without writing until save', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 19
    saveCharacter(adrik)
    expect(localStorage.getItem(LIBRARY_STORAGE_KEY)).toBeNull()
    const loaded = loadLibrary()
    expect(loaded.migratedFromLegacy).toBe(true)
    expect(loaded.library.activeCharacterId).toBe(ADRIK_LOCAL_ID)
    expect(loaded.library.characters[0]?.state.currentHp).toBe(19)
    expect(localStorage.getItem(LIBRARY_STORAGE_KEY)).toBeNull()
  })

  it('dual-writes Adrik to the old key and does not copy HP onto another character', () => {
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
    library = replaceActiveState(library, {
      ...library.characters.find((c) => c.id === library.activeCharacterId)!.state,
      currentHp: 4,
    })
    saveLibrary(library)
    const reloaded = loadLibrary()
    expect(reloaded.library.characters).toHaveLength(2)
    const bram = reloaded.library.characters.find((c) => c.state.identity.name === 'Bram')
    const adrik = reloaded.library.characters.find((c) => c.id === ADRIK_LOCAL_ID)
    expect(bram?.state.currentHp).toBe(4)
    expect(adrik?.state.currentHp).toBe(38)
    const legacy = loadCharacter()
    expect(legacy.character.identity.name).toBe('Adrik Frostbeard')
    expect(legacy.character.currentHp).toBe(38)
  })

  it('importing a backup adds a character instead of wiping Adrik', () => {
    let library = emptyAdrikLibrary()
    const other = createDefaultAdrik()
    other.identity = { ...other.identity, name: 'Imported' }
    other.currentHp = 11
    library = addImportedCharacter(library, other)
    saveLibrary(library)
    const loaded = loadLibrary()
    expect(loaded.library.characters).toHaveLength(2)
    expect(loaded.library.characters.some((c) => c.id === ADRIK_LOCAL_ID)).toBe(true)
    expect(loaded.library.characters.some((c) => c.state.identity.name === 'Imported' && c.state.currentHp === 11)).toBe(
      true,
    )
    expect(toBackup(createDefaultAdrik(), 't').app).toBe('adrik-companion')
  })

  it('does not replace a corrupt library with a silent Adrik-only save', () => {
    localStorage.setItem(LIBRARY_STORAGE_KEY, '{not json')
    const loaded = loadLibrary()
    expect(loaded.corrupt).toBe(true)
    expect(loaded.corruptRaw).toBe('{not json')
    expect(localStorage.getItem(LIBRARY_STORAGE_KEY)).toBe('{not json')
  })
})
