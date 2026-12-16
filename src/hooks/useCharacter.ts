import { useCallback, useMemo, useState } from 'react'
import { createDefaultAdrik, type NewCharacterDraft } from '../data/defaults.ts'
import {
  calculatedEquipmentAc,
  calculatedSpeed,
  concentrationSaveDc,
  effectiveAbilityMod,
} from '../logic/calculations.ts'
import {
  applyDamageToCharacter,
  applyHealToCharacter,
  applyHitDieHeal,
  applyLongRest,
  applyShortRest,
  applyTempHp,
  beginTurn,
  dropConcentration,
  restoreHitDie,
  restoreSpellSlot,
  restoreUse,
  spendHitDie,
  spendSpellSlot,
  spendUse,
  startConcentration,
  toggleAction,
  clampExhaustion,
  applyDeathSaveToCharacter,
  type DamageApplyOptions,
  type TempHpChoice,
} from '../logic/resources.ts'
import { exportLibraryBackup, inspectBackupText, mergeLibraries, validateLibraryBackup } from '../logic/backup.ts'
import { applyLevelUp, type LevelUpApply } from '../logic/progression.ts'
import { toggleCantrip, togglePrepared } from '../logic/spellbook.ts'
import {
  addImportedCharacter,
  archiveCharacter,
  createCharacter,
  deleteCharacter,
  duplicateCharacter,
  replaceActiveState,
  restoreCharacter,
  selectCharacter,
} from '../logic/characterLibrary.ts'
import { exportBackup, loadLibrary, saveLibrary } from '../logic/storage.ts'
import type {
  ActionEconomy,
  CharacterRecord,
  CharacterState,
  CombatEffect,
  CustomResource,
  ExtraWeapon,
  JournalSession,
  LibrarySpell,
  LocalCharacterLibrary,
  Spell,
  SpellSlotLevel,
} from '../types.ts'
import { ADRIK_LOCAL_ID } from '../types.ts'
import { EMPTY_DEATH_SAVES } from '../types.ts'
import type { DeathSaveOutcome } from '../logic/dice.ts'

const UNDO_LIMIT = 20

export type TabId = 'combat' | 'spells' | 'features' | 'journal' | 'character'

function persistLibrary(
  next: LocalCharacterLibrary,
  setSavedAt: (value: string | null) => void,
  setSaveError: (value: string | null) => void,
) {
  try {
    setSavedAt(saveLibrary(next))
    setSaveError(null)
  } catch (error) {
    setSaveError(error instanceof Error ? error.message : 'Could not save to this device.')
  }
}

export function useCharacter() {
  const initial = useMemo(() => loadLibrary(), [])
  const [library, setLibrary] = useState<LocalCharacterLibrary>(initial.library)
  const [savedAt, setSavedAt] = useState<string | null>(initial.savedAt)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [corrupt, setCorrupt] = useState(initial.corrupt)
  const [corruptRaw, setCorruptRaw] = useState<string | null>(initial.corruptRaw)
  const [loadErrors, setLoadErrors] = useState<string[]>(initial.errors)
  const [undo, setUndo] = useState<CharacterState[]>([])

  const activeRecord = library.characters.find((record) => record.id === library.activeCharacterId)
  const state = activeRecord?.state ?? createDefaultAdrik()

  const persist = useCallback((next: LocalCharacterLibrary) => {
    persistLibrary(next, setSavedAt, setSaveError)
  }, [])

  const commitLibrary = useCallback(
    (next: LocalCharacterLibrary) => {
      setCorrupt(false)
      setLibrary(next)
      persist(next)
    },
    [persist],
  )

  const commit = useCallback(
    (next: CharacterState, recordUndo: boolean) => {
      if (recordUndo) {
        setUndo((stack) => [...stack.slice(-(UNDO_LIMIT - 1)), state])
      }
      const nextLibrary = replaceActiveState(library, next)
      setCorrupt(false)
      setLibrary(nextLibrary)
      persist(nextLibrary)
    },
    [library, persist, state],
  )

  const patch = useCallback(
    (updater: (current: CharacterState) => CharacterState, recordUndo = false) => {
      commit(updater(state), recordUndo)
    },
    [commit, state],
  )

  const applyLibraryOp = useCallback(
    (result: { ok: true; library: LocalCharacterLibrary } | { ok: false; reason: string }) => {
      if (!result.ok) return result
      setUndo([])
      commitLibrary(result.library)
      return result
    },
    [commitLibrary],
  )

  const undoLast = useCallback(() => {
    setUndo((stack) => {
      const previous = stack[stack.length - 1]
      if (!previous) return stack
      const nextLibrary = replaceActiveState(library, previous)
      setLibrary(nextLibrary)
      persist(nextLibrary)
      return stack.slice(0, -1)
    })
  }, [library, persist])

  const damage = useCallback(
    (amount: number, options: DamageApplyOptions = {}) => {
      const concentrating = state.concentration.active && amount > 0
      const wouldStayConscious =
        applyDamageToCharacter(state, amount, options).currentHp > 0
      patch((current) => applyDamageToCharacter(current, amount, options), true)
      if (concentrating && wouldStayConscious) {
        return { concentrationDc: concentrationSaveDc(amount) }
      }
      return { concentrationDc: null as number | null }
    },
    [patch, state],
  )

  const heal = useCallback(
    (amount: number) => {
      patch((current) => applyHealToCharacter(current, amount), true)
    },
    [patch],
  )

  const fullHeal = useCallback(() => {
    patch((current) => applyHealToCharacter(current, current.maxHp), true)
  }, [patch])

  const addTempHp = useCallback(
    (amount: number, choice: TempHpChoice = 'replace') => {
      patch((current) => ({ ...current, tempHp: applyTempHp(current.tempHp, amount, choice) }), true)
    },
    [patch],
  )

  const castSpell = useCallback(
    (
      level: SpellSlotLevel | null,
      concentration: { spellId: string; spellName: string; replace: boolean } | null,
    ) => {
      patch((current) => {
        let next = current
        if (level != null) {
          next = { ...next, spellSlots: spendSpellSlot(next.spellSlots, level) }
        }
        if (concentration) {
          next = {
            ...next,
            concentration: startConcentration(
              next.concentration,
              { spellId: concentration.spellId, spellName: concentration.spellName },
              concentration.replace,
            ),
          }
        }
        return next
      }, true)
    },
    [patch],
  )

  const spendSlot = useCallback(
    (level: SpellSlotLevel) => {
      patch((current) => ({ ...current, spellSlots: spendSpellSlot(current.spellSlots, level) }), true)
    },
    [patch],
  )

  const restoreSlot = useCallback(
    (level: SpellSlotLevel) => {
      patch((current) => ({ ...current, spellSlots: restoreSpellSlot(current.spellSlots, level) }), true)
    },
    [patch],
  )

  const spendFlare = useCallback(() => {
    patch((current) => ({
      ...current,
      wardingFlare: {
        ...current.wardingFlare,
        used: spendUse(current.wardingFlare.used, current.wardingFlare.max),
      },
    }), true)
  }, [patch])

  const restoreFlare = useCallback(() => {
    patch((current) => ({
      ...current,
      wardingFlare: { ...current.wardingFlare, used: restoreUse(current.wardingFlare.used) },
    }), true)
  }, [patch])

  const spendChannel = useCallback(() => {
    patch((current) => ({
      ...current,
      channelDivinity: {
        ...current.channelDivinity,
        used: spendUse(current.channelDivinity.used, current.channelDivinity.max),
      },
    }), true)
  }, [patch])

  const restoreChannel = useCallback(() => {
    patch((current) => ({
      ...current,
      channelDivinity: {
        ...current.channelDivinity,
        used: restoreUse(current.channelDivinity.used),
      },
    }), true)
  }, [patch])

  const shortRest = useCallback(() => {
    patch((current) => applyShortRest(current), true)
  }, [patch])

  const longRest = useCallback((restoreHpToMax: boolean, endConcentration = false) => {
    patch((current) => applyLongRest(current, restoreHpToMax, endConcentration), true)
  }, [patch])

  const importBackup = useCallback((text: string) => {
    const inspected = inspectBackupText(text)
    if (inspected.kind === 'invalid') return { ok: false as const, errors: inspected.errors }
    if (inspected.kind === 'library') {
      return { ok: false as const, errors: ['That file is a full library backup. Import it from the character list.'] }
    }
    commit(inspected.character, true)
    return { ok: true as const, character: inspected.character }
  }, [commit])

  const importAsNewCharacter = useCallback((text: string) => {
    const inspected = inspectBackupText(text)
    if (inspected.kind === 'invalid') return { ok: false as const, errors: inspected.errors }
    if (inspected.kind === 'library') {
      return { ok: false as const, errors: ['That file is a full library backup. Use Restore library on this screen.'] }
    }
    const next = addImportedCharacter(library, inspected.character)
    setUndo([])
    setCorrupt(false)
    setLibrary(next)
    persist(next)
    return { ok: true as const, character: inspected.character }
  }, [library, persist])

  const inspectLibraryFile = useCallback((text: string) => inspectBackupText(text), [])

  const restoreLibraryBackup = useCallback((text: string) => {
    const inspected = inspectBackupText(text)
    if (inspected.kind !== 'library') {
      return { ok: false as const, errors: inspected.kind === 'invalid' ? inspected.errors : ['That file is not a full library backup.'] }
    }
    const result = validateLibraryBackup(inspected.backup)
    if (!result.ok) return result
    setUndo([])
    setCorrupt(false)
    setCorruptRaw(null)
    setLoadErrors([])
    commitLibrary(result.library)
    return { ok: true as const, library: result.library }
  }, [commitLibrary])

  const mergeLibraryBackup = useCallback((text: string) => {
    const inspected = inspectBackupText(text)
    if (inspected.kind !== 'library') {
      return { ok: false as const, errors: inspected.kind === 'invalid' ? inspected.errors : ['That file is not a full library backup.'] }
    }
    const result = validateLibraryBackup(inspected.backup)
    if (!result.ok) return result
    const next = mergeLibraries(library, result.library)
    setUndo([])
    setCorrupt(false)
    commitLibrary(next)
    return { ok: true as const, library: next }
  }, [commitLibrary, library])

  const resetDefault = useCallback(() => {
    if (library.activeCharacterId !== ADRIK_LOCAL_ID) return
    commit(createDefaultAdrik(), true)
  }, [commit, library.activeCharacterId])

  const dismissCorrupt = useCallback(() => {
    setCorrupt(false)
    persist(library)
  }, [library, persist])

  const keepCorruptDefault = useCallback(() => {
    const next = replaceActiveState(library, createDefaultAdrik())
    setCorrupt(false)
    setCorruptRaw(null)
    setLoadErrors([])
    setUndo([])
    setLibrary(next)
    persist(next)
  }, [library, persist])

  const exportCorruptRaw = useCallback(() => corruptRaw, [corruptRaw])

  const openCharacter = useCallback(
    (id: string) => applyLibraryOp(selectCharacter(library, id)),
    [applyLibraryOp, library],
  )
  const makeCharacter = useCallback(
    (draft: NewCharacterDraft) => applyLibraryOp(createCharacter(library, draft)),
    [applyLibraryOp, library],
  )
  const copyCharacter = useCallback(
    (id: string) => applyLibraryOp(duplicateCharacter(library, id)),
    [applyLibraryOp, library],
  )
  const shelfCharacter = useCallback(
    (id: string) => applyLibraryOp(archiveCharacter(library, id)),
    [applyLibraryOp, library],
  )
  const unshelfCharacter = useCallback(
    (id: string) => applyLibraryOp(restoreCharacter(library, id)),
    [applyLibraryOp, library],
  )
  const removeCharacter = useCallback(
    (id: string) => applyLibraryOp(deleteCharacter(library, id)),
    [applyLibraryOp, library],
  )

  const exportCharacterText = useCallback(
    (record: CharacterRecord) => exportBackup(record.state, record.updatedAt),
    [],
  )

  const acInfo = calculatedEquipmentAc(state.equipment, effectiveAbilityMod(state, 'dex'))
  const speedCalc = calculatedSpeed(state)

  return {
    state,
    library,
    activeCharacterId: library.activeCharacterId,
    savedAt,
    saveError,
    corrupt,
    loadErrors,
    canUndo: undo.length > 0,
    acInfo,
    speedCalc,
    patch,
    undoLast,
    damage,
    heal,
    fullHeal,
    addTempHp,
    spendSlot,
    castSpell,
    restoreSlot,
    spendFlare,
    restoreFlare,
    spendChannel,
    restoreChannel,
    shortRest,
    longRest,
    spendHitDie: () => patch(spendHitDie, true),
    restoreHitDie: () => patch(restoreHitDie, true),
    spendHitDieAndHeal: (roll: number) => patch((current) => applyHitDieHeal(current, roll), true),
    newTurn: () => patch(beginTurn, true),
    toggleAction: (key: keyof ActionEconomy) =>
      patch((current) => ({ ...current, actionEconomy: toggleAction(current.actionEconomy, key) }), true),
    setExhaustion: (level: number) =>
      patch((current) => ({ ...current, exhaustion: clampExhaustion(level) }), true),
    dropConcentration: () => patch((current) => ({ ...current, concentration: dropConcentration() }), true),
    setConcentration: (spellId: string | null, spellName: string, replace: boolean, notes = '') =>
      patch(
        (current) => ({
          ...current,
          concentration: startConcentration(current.concentration, { spellId, spellName, notes }, replace),
        }),
        true,
      ),
    recordDeathSave: (outcome: DeathSaveOutcome) =>
      patch((current) => applyDeathSaveToCharacter(current, outcome), true),
    resetDeathSaves: () => patch((current) => ({ ...current, deathSaves: { ...EMPTY_DEATH_SAVES } }), true),
    addEffect: (effect: CombatEffect) =>
      patch((current) => ({ ...current, effects: [...current.effects, effect] })),
    updateEffect: (effect: CombatEffect) =>
      patch((current) => ({
        ...current,
        effects: current.effects.map((item) => (item.id === effect.id ? effect : item)),
      })),
    removeEffect: (id: string) =>
      patch((current) => ({ ...current, effects: current.effects.filter((item) => item.id !== id) })),
    addResource: (resource: CustomResource) =>
      patch((current) => ({ ...current, customResources: [...current.customResources, resource] })),
    updateResource: (resource: CustomResource) =>
      patch((current) => ({
        ...current,
        customResources: current.customResources.map((item) => (item.id === resource.id ? resource : item)),
      })),
    removeResource: (id: string) =>
      patch((current) => ({
        ...current,
        customResources: current.customResources.filter((item) => item.id !== id),
      })),
    addSession: (session: JournalSession) =>
      patch((current) => ({
        ...current,
        journal: { ...current.journal, sessions: [...current.journal.sessions, session] },
      })),
    updateSession: (session: JournalSession) =>
      patch((current) => ({
        ...current,
        journal: {
          ...current.journal,
          sessions: current.journal.sessions.map((item) => (item.id === session.id ? session : item)),
        },
      })),
    removeSession: (id: string) =>
      patch((current) => ({
        ...current,
        journal: {
          ...current.journal,
          sessions: current.journal.sessions.filter((item) => item.id !== id),
        },
      })),
    confirmLevelUp: (apply: LevelUpApply) => patch((current) => applyLevelUp(current, apply), true),
    togglePrepared: (spellId: string) => {
      const result = togglePrepared(state, spellId)
      if (result.ok) {
        patch((current) => ({ ...current, preparedSpellIds: result.preparedSpellIds }))
      }
      return result
    },
    toggleCantrip: (spellId: string) => {
      const result = toggleCantrip(state, spellId)
      if (result.ok) {
        patch((current) => ({ ...current, knownCantripIds: result.knownCantripIds }))
      }
      return result
    },
    addCustomLibrarySpell: (spell: LibrarySpell) =>
      patch((current) => ({
        ...current,
        customLibrarySpells: [...current.customLibrarySpells, spell],
      })),
    setSpellNote: (spellId: string, notes: string) =>
      patch((current) => ({
        ...current,
        spellNotes: { ...current.spellNotes, [spellId]: notes },
      })),
    importBackup,
    importAsNewCharacter,
    inspectLibraryFile,
    restoreLibraryBackup,
    mergeLibraryBackup,
    exportText: () => exportBackup(state, savedAt ?? new Date().toISOString()),
    exportLibraryText: () => exportLibraryBackup(library, savedAt ?? new Date().toISOString()),
    exportCharacterText,
    exportCorruptRaw,
    openCharacter,
    makeCharacter,
    copyCharacter,
    archiveCharacter: shelfCharacter,
    restoreCharacter: unshelfCharacter,
    deleteCharacter: removeCharacter,
    resetDefault,
    dismissCorrupt,
    keepCorruptDefault,
    updateSpell: (spell: Spell) =>
      patch((current) => ({
        ...current,
        spells: current.spells.map((s) => (s.id === spell.id ? spell : s)),
      })),
    addSpell: (spell: Spell) =>
      patch((current) => ({ ...current, spells: [...current.spells, spell] })),
    removeSpell: (id: string) =>
      patch((current) => ({
        ...current,
        spells: current.spells.filter((s) => s.id !== id || s.locked),
      })),
    addEquipment: (item: CharacterState['equipment'][number]) =>
      patch((current) => ({ ...current, equipment: [...current.equipment, item] })),
    updateEquipment: (item: CharacterState['equipment'][number]) =>
      patch((current) => ({
        ...current,
        equipment: current.equipment.map((e) => (e.id === item.id ? item : e)),
      })),
    removeEquipment: (id: string) =>
      patch((current) => ({
        ...current,
        equipment: current.equipment.filter((e) => e.id !== id),
      })),
    addWeapon: (weapon: ExtraWeapon) =>
      patch((current) => ({ ...current, extraWeapons: [...current.extraWeapons, weapon] })),
    updateWeapon: (weapon: ExtraWeapon) =>
      patch((current) => ({
        ...current,
        extraWeapons: current.extraWeapons.map((w) => (w.id === weapon.id ? weapon : w)),
      })),
    removeWeapon: (id: string) =>
      patch((current) => ({
        ...current,
        extraWeapons: current.extraWeapons.filter((w) => w.id !== id),
      })),
    toggleCondition: (name: string) =>
      patch((current) => ({
        ...current,
        conditions: current.conditions.includes(name)
          ? current.conditions.filter((c) => c !== name)
          : [...current.conditions, name],
      })),
  }
}

export type CharacterStore = ReturnType<typeof useCharacter>
