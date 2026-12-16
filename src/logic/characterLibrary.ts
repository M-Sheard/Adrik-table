import { createBlankCharacter, createDefaultAdrik, type NewCharacterDraft } from '../data/defaults.ts'
import type { CharacterRecord, CharacterState, LocalCharacterLibrary } from '../types.ts'
import {
  ADRIK_LOCAL_ID,
  LIBRARY_FORMAT,
  LIBRARY_FORMAT_VERSION,
  RULESET_2014_5E,
} from '../types.ts'
import { migrateCharacter, parseCharacter } from './validate.ts'

export type WrapOptions = {
  id?: string
  ownerUserId?: string | null
  createdAt?: string
  updatedAt?: string
  archived?: boolean
}

export type LibraryOpResult =
  | { ok: true; library: LocalCharacterLibrary }
  | { ok: false; reason: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloneState(state: CharacterState): CharacterState {
  return structuredClone(state)
}

export function wrapCharacter(state: CharacterState, options: WrapOptions = {}): CharacterRecord {
  const snapshot = cloneState(state)
  const now = options.updatedAt ?? options.createdAt ?? new Date().toISOString()
  return {
    id: options.id ?? crypto.randomUUID(),
    ownerUserId: options.ownerUserId ?? null,
    ruleset: RULESET_2014_5E,
    schemaVersion: snapshot.version,
    createdAt: options.createdAt ?? now,
    updatedAt: options.updatedAt ?? now,
    archived: options.archived ?? false,
    state: snapshot,
  }
}

export function unwrapCharacter(record: CharacterRecord): CharacterState {
  return record.state
}

export function activeCharacter(library: LocalCharacterLibrary): CharacterRecord | undefined {
  return library.characters.find((record) => record.id === library.activeCharacterId)
}

export function activeCharacterState(library: LocalCharacterLibrary): CharacterState | undefined {
  const record = activeCharacter(library)
  return record ? unwrapCharacter(record) : undefined
}

export function emptyAdrikLibrary(savedAt?: string): LocalCharacterLibrary {
  const record = wrapCharacter(createDefaultAdrik(), {
    id: ADRIK_LOCAL_ID,
    createdAt: savedAt,
    updatedAt: savedAt,
  })
  return {
    format: LIBRARY_FORMAT,
    formatVersion: LIBRARY_FORMAT_VERSION,
    activeCharacterId: record.id,
    characters: [record],
  }
}

export function ensureActive(library: LocalCharacterLibrary): LocalCharacterLibrary {
  if (library.characters.length === 0) return emptyAdrikLibrary()
  const active = activeCharacter(library)
  if (active && !active.archived) return library
  const playable = library.characters.find((record) => !record.archived) ?? library.characters[0]
  return { ...library, activeCharacterId: playable.id }
}

function parseRecord(raw: unknown, errors: string[], index: number): CharacterRecord | null {
  if (!isRecord(raw)) {
    errors.push(`Character ${index + 1} is not an object.`)
    return null
  }
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : ''
  if (!id) {
    errors.push(`Character ${index + 1} is missing an id.`)
    return null
  }
  const stateRaw = raw.state ?? raw.character
  const recordErrors: string[] = []
  const parsed = parseCharacter(stateRaw, recordErrors)
  if (!parsed || recordErrors.length) {
    errors.push(...(recordErrors.length ? recordErrors : [`Character ${index + 1} could not be read.`]))
    return null
  }
  const state = migrateCharacter(parsed)
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString()
  return {
    id,
    ownerUserId: typeof raw.ownerUserId === 'string' ? raw.ownerUserId : null,
    ruleset: raw.ruleset === RULESET_2014_5E ? RULESET_2014_5E : RULESET_2014_5E,
    schemaVersion: state.version,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
    archived: raw.archived === true,
    state,
  }
}

const LIBRARY_FORMATS = new Set([LIBRARY_FORMAT, 'adrik-table-library'])

export function parseLibrary(raw: unknown, errors: string[]): LocalCharacterLibrary | null {
  if (!isRecord(raw)) {
    errors.push('That file is not a character library.')
    return null
  }
  if (!LIBRARY_FORMATS.has(String(raw.format)) || !Array.isArray(raw.characters)) {
    if (isRecord(raw) && raw.format != null && !LIBRARY_FORMATS.has(String(raw.format))) {
      errors.push('This file is not an Adrik Table character library.')
    }
    return null
  }
  if (typeof raw.formatVersion === 'number' && raw.formatVersion > LIBRARY_FORMAT_VERSION) {
    errors.push(`Unsupported library version (${String(raw.formatVersion)}).`)
    return null
  }
  if (raw.characters.length === 0) {
    errors.push('The library has no characters.')
    return null
  }
  const characters: CharacterRecord[] = []
  const seen = new Set<string>()
  for (let index = 0; index < raw.characters.length; index += 1) {
    const record = parseRecord(raw.characters[index], errors, index)
    if (!record) return null
    if (seen.has(record.id)) {
      errors.push(`Duplicate character id ${record.id}.`)
      return null
    }
    seen.add(record.id)
    characters.push(record)
  }
  if (errors.length || !characters.length) return null
  if (typeof raw.activeCharacterId !== 'string' || !seen.has(raw.activeCharacterId)) {
    errors.push('The active character is missing or does not match a saved id.')
    return null
  }
  return ensureActive({
    format: LIBRARY_FORMAT,
    formatVersion: LIBRARY_FORMAT_VERSION,
    activeCharacterId: raw.activeCharacterId,
    characters,
  })
}

/**
 * Convert the current single-character backup into a library without writing storage.
 */
export function libraryFromLegacyPayload(raw: unknown, savedAt?: string): {
  library: LocalCharacterLibrary
  fromLegacy: boolean
  errors: string[]
} {
  const errors: string[] = []
  const parsedLibrary = parseLibrary(raw, errors)
  if (parsedLibrary) {
    return { library: parsedLibrary, fromLegacy: false, errors: [] }
  }
  errors.length = 0
  const wrapper = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const payload = wrapper.character ?? raw
  const character = parseCharacter(payload, errors)
  if (!character || errors.length) {
    return { library: emptyAdrikLibrary(savedAt), fromLegacy: true, errors }
  }
  const state = migrateCharacter(character)
  const timestamp =
    typeof wrapper.savedAt === 'string' ? wrapper.savedAt : savedAt ?? new Date().toISOString()
  const record = wrapCharacter(state, {
    id: ADRIK_LOCAL_ID,
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  return {
    library: {
      format: LIBRARY_FORMAT,
      formatVersion: LIBRARY_FORMAT_VERSION,
      activeCharacterId: record.id,
      characters: [record],
    },
    fromLegacy: true,
    errors: [],
  }
}

export function replaceActiveState(
  library: LocalCharacterLibrary,
  next: CharacterState,
  updatedAt = new Date().toISOString(),
): LocalCharacterLibrary {
  const snapshot = cloneState(next)
  return {
    ...library,
    characters: library.characters.map((record) =>
      record.id === library.activeCharacterId
        ? { ...record, updatedAt, schemaVersion: snapshot.version, state: snapshot }
        : { ...record, state: cloneState(record.state) },
    ),
  }
}

export function selectCharacter(library: LocalCharacterLibrary, id: string): LibraryOpResult {
  const record = library.characters.find((item) => item.id === id)
  if (!record) return { ok: false, reason: 'That character is not on this device.' }
  if (record.archived) return { ok: false, reason: 'Restore this character before using it.' }
  return { ok: true, library: { ...library, activeCharacterId: id } }
}

export function createCharacter(library: LocalCharacterLibrary, draft: NewCharacterDraft): LibraryOpResult {
  const record = wrapCharacter(createBlankCharacter(draft))
  return {
    ok: true,
    library: {
      ...library,
      activeCharacterId: record.id,
      characters: [...library.characters, record],
    },
  }
}

export function duplicateCharacter(library: LocalCharacterLibrary, id: string): LibraryOpResult {
  const source = library.characters.find((item) => item.id === id)
  if (!source) return { ok: false, reason: 'That character is not on this device.' }
  const copy = cloneState(source.state)
  copy.identity = { ...copy.identity, name: `${copy.identity.name} (copy)` }
  const record = wrapCharacter(copy)
  return {
    ok: true,
    library: {
      ...library,
      activeCharacterId: record.id,
      characters: [...library.characters, record],
    },
  }
}

export function archiveCharacter(library: LocalCharacterLibrary, id: string): LibraryOpResult {
  const source = library.characters.find((item) => item.id === id)
  if (!source) return { ok: false, reason: 'That character is not on this device.' }
  const next: LocalCharacterLibrary = {
    ...library,
    characters: library.characters.map((item) => (item.id === id ? { ...item, archived: true } : item)),
  }
  return { ok: true, library: ensureActive(next) }
}

export function restoreCharacter(library: LocalCharacterLibrary, id: string): LibraryOpResult {
  const source = library.characters.find((item) => item.id === id)
  if (!source) return { ok: false, reason: 'That character is not on this device.' }
  return {
    ok: true,
    library: {
      ...library,
      characters: library.characters.map((item) => (item.id === id ? { ...item, archived: false } : item)),
    },
  }
}

export function deleteCharacter(library: LocalCharacterLibrary, id: string): LibraryOpResult {
  if (library.characters.length <= 1) {
    return { ok: false, reason: 'Keep at least one character on this device.' }
  }
  const remaining = library.characters.filter((item) => item.id !== id)
  if (remaining.length === library.characters.length) {
    return { ok: false, reason: 'That character is not on this device.' }
  }
  return { ok: true, library: ensureActive({ ...library, characters: remaining }) }
}

export function addImportedCharacter(
  library: LocalCharacterLibrary,
  state: CharacterState,
): LocalCharacterLibrary {
  const record = wrapCharacter(state)
  return {
    ...library,
    activeCharacterId: record.id,
    characters: [...library.characters, record],
  }
}

export function characterFileName(state: CharacterState): string {
  const slug = state.identity.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'character'}.json`
}
