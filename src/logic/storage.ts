import { createDefaultAdrik } from '../data/defaults.ts'
import type { CharacterState, LocalCharacterLibrary } from '../types.ts'
import { ADRIK_LOCAL_ID } from '../types.ts'
import {
  emptyAdrikLibrary,
  ensureActive,
  libraryFromLegacyPayload,
  parseLibrary,
} from './characterLibrary.ts'
import { migrateCharacter, parseCharacter, toBackup } from './validate.ts'

export const STORAGE_KEY = 'adrik-companion-v1'
export const LIBRARY_STORAGE_KEY = 'adrik-companion-library-v1'
export const LIBRARY_TMP_KEY = 'adrik-companion-library-v1-tmp'
export const LIBRARY_LAST_GOOD_KEY = 'adrik-companion-library-v1-last-good'
export const LIBRARY_CORRUPT_KEY = 'adrik-companion-library-v1-corrupt'

export type LoadResult = {
  character: CharacterState
  savedAt: string | null
  corrupt: boolean
}

export type LibraryLoadResult = {
  library: LocalCharacterLibrary
  savedAt: string | null
  corrupt: boolean
  migratedFromLegacy: boolean
  errors: string[]
  corruptRaw: string | null
}

function readItem(key: string): string | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem(key)
}

function writeItem(key: string, value: string) {
  localStorage.setItem(key, value)
}

export function loadCharacter(): LoadResult {
  if (typeof localStorage === 'undefined') {
    return { character: createDefaultAdrik(), savedAt: null, corrupt: false }
  }
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    return { character: createDefaultAdrik(), savedAt: null, corrupt: false }
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    const errors: string[] = []
    const wrapper = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    const payload = wrapper.character ?? parsed
    const character = parseCharacter(payload, errors)
    if (!character || errors.length) {
      return { character: createDefaultAdrik(), savedAt: null, corrupt: true }
    }
    const savedAt = typeof wrapper.savedAt === 'string' ? wrapper.savedAt : null
    return { character: migrateCharacter(character), savedAt, corrupt: false }
  } catch {
    return { character: createDefaultAdrik(), savedAt: null, corrupt: true }
  }
}

export function saveCharacter(character: CharacterState): string {
  const savedAt = new Date().toISOString()
  const body = JSON.stringify(toBackup(character, savedAt))
  localStorage.setItem(STORAGE_KEY, body)
  return savedAt
}

function dualWriteAdrik(library: LocalCharacterLibrary, savedAt: string) {
  const adrik = library.characters.find((record) => record.id === ADRIK_LOCAL_ID)
  if (!adrik) return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toBackup(adrik.state, savedAt)))
}

function parseStoredLibrary(raw: string): {
  library: LocalCharacterLibrary | null
  savedAt: string | null
  errors: string[]
} {
  const errors: string[] = []
  try {
    const parsed: unknown = JSON.parse(raw)
    const library = parseLibrary(parsed, errors)
    const wrapper = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    const savedAt = typeof wrapper.savedAt === 'string' ? wrapper.savedAt : null
    if (library && errors.length === 0) {
      return { library: ensureActive(library), savedAt, errors: [] }
    }
    return { library: null, savedAt, errors: errors.length ? errors : ['The saved library could not be read.'] }
  } catch {
    return { library: null, savedAt: null, errors: ['The saved library is not valid JSON.'] }
  }
}

function stashCorrupt(raw: string) {
  try {
    writeItem(LIBRARY_CORRUPT_KEY, raw)
  } catch {
    // Keep going; the on-screen error still tells the user not to overwrite.
  }
}

export function loadLibrary(): LibraryLoadResult {
  if (typeof localStorage === 'undefined') {
    return {
      library: emptyAdrikLibrary(),
      savedAt: null,
      corrupt: false,
      migratedFromLegacy: false,
      errors: [],
      corruptRaw: null,
    }
  }

  const libraryRaw = readItem(LIBRARY_STORAGE_KEY) ?? readItem(LIBRARY_TMP_KEY)
  if (libraryRaw) {
    const parsed = parseStoredLibrary(libraryRaw)
    if (parsed.library) {
      return {
        library: parsed.library,
        savedAt: parsed.savedAt,
        corrupt: false,
        migratedFromLegacy: false,
        errors: [],
        corruptRaw: null,
      }
    }
    stashCorrupt(libraryRaw)
    const lastGoodRaw = readItem(LIBRARY_LAST_GOOD_KEY)
    const lastGood = lastGoodRaw ? parseStoredLibrary(lastGoodRaw) : { library: null, savedAt: null, errors: [] }
    return {
      library: lastGood.library ?? emptyAdrikLibrary(),
      savedAt: lastGood.savedAt,
      corrupt: true,
      migratedFromLegacy: false,
      errors: parsed.errors,
      corruptRaw: libraryRaw,
    }
  }

  const legacy = loadCharacter()
  if (!readItem(STORAGE_KEY)) {
    return {
      library: emptyAdrikLibrary(),
      savedAt: null,
      corrupt: false,
      migratedFromLegacy: false,
      errors: [],
      corruptRaw: null,
    }
  }
  const payload = readLegacyPayload()
  const migrated = libraryFromLegacyPayload(payload, legacy.savedAt ?? undefined)
  return {
    library: migrated.library,
    savedAt: legacy.savedAt,
    corrupt: legacy.corrupt || migrated.errors.length > 0,
    migratedFromLegacy: true,
    errors: migrated.errors,
    corruptRaw: legacy.corrupt ? readItem(STORAGE_KEY) : null,
  }
}

function readLegacyPayload(): unknown {
  try {
    const raw = readItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

export function saveLibrary(library: LocalCharacterLibrary): string {
  const savedAt = new Date().toISOString()
  const body = JSON.stringify({
    ...ensureActive(library),
    savedAt,
  })
  try {
    writeItem(LIBRARY_TMP_KEY, body)
    writeItem(LIBRARY_STORAGE_KEY, body)
    writeItem(LIBRARY_LAST_GOOD_KEY, body)
    localStorage.removeItem(LIBRARY_TMP_KEY)
    dualWriteAdrik(library, savedAt)
  } catch (error) {
    const quota =
      error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22)
    throw quota ? new Error('This device is out of storage space. Export a backup before continuing.') : error
  }
  return savedAt
}

export function exportBackup(character: CharacterState, savedAt: string): string {
  return JSON.stringify(toBackup(character, savedAt), null, 2)
}

export function clearLibraryForTests() {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(LIBRARY_STORAGE_KEY)
  localStorage.removeItem(LIBRARY_TMP_KEY)
  localStorage.removeItem(LIBRARY_LAST_GOOD_KEY)
  localStorage.removeItem(LIBRARY_CORRUPT_KEY)
}
