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
}

function readJson(key: string): unknown | undefined {
  if (typeof localStorage === 'undefined') return undefined
  const raw = localStorage.getItem(key)
  if (!raw) return undefined
  return JSON.parse(raw)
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

export function loadLibrary(): LibraryLoadResult {
  if (typeof localStorage === 'undefined') {
    return { library: emptyAdrikLibrary(), savedAt: null, corrupt: false, migratedFromLegacy: false }
  }

  const libraryRaw = localStorage.getItem(LIBRARY_STORAGE_KEY)
  if (libraryRaw) {
    try {
      const parsed: unknown = JSON.parse(libraryRaw)
      const errors: string[] = []
      const library = parseLibrary(parsed, errors)
      if (library && errors.length === 0) {
        const wrapper = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
        const savedAt = typeof wrapper.savedAt === 'string' ? wrapper.savedAt : null
        return { library: ensureActive(library), savedAt, corrupt: false, migratedFromLegacy: false }
      }
    } catch {
      // Fall through to the legacy single-character file.
    }
    const legacy = loadCharacter()
    const migrated = libraryFromLegacyPayload(
      legacy.corrupt ? undefined : readLegacyPayload(),
      legacy.savedAt ?? undefined,
    )
    return {
      library: migrated.library,
      savedAt: legacy.savedAt,
      corrupt: true,
      migratedFromLegacy: true,
    }
  }

  const legacy = loadCharacter()
  if (!localStorage.getItem(STORAGE_KEY)) {
    return { library: emptyAdrikLibrary(), savedAt: null, corrupt: false, migratedFromLegacy: false }
  }
  const payload = readLegacyPayload()
  const migrated = libraryFromLegacyPayload(payload, legacy.savedAt ?? undefined)
  return {
    library: migrated.library,
    savedAt: legacy.savedAt,
    corrupt: legacy.corrupt,
    migratedFromLegacy: true,
  }
}

function readLegacyPayload(): unknown {
  try {
    return readJson(STORAGE_KEY)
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
  localStorage.setItem(LIBRARY_STORAGE_KEY, body)
  dualWriteAdrik(library, savedAt)
  return savedAt
}

export function exportBackup(character: CharacterState, savedAt: string): string {
  return JSON.stringify(toBackup(character, savedAt), null, 2)
}
