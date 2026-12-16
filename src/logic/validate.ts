import { createBlankCharacter, createDefaultAdrik, DOMAIN_SPELL_IDS } from '../data/defaults.ts'
import { emptyLibrarySpell, isDomainSpellId, matchLibraryIdByName } from '../data/spellLibrary.ts'
import { hitDieForClass, isLightDomain } from './identity.ts'
import type {
  Ability,
  BackupFile,
  CharacterState,
  CombatEffect,
  CustomResource,
  Equipment,
  EquipmentCategory,
  JournalSession,
  LibrarySpell,
  ResourceRecharge,
  Spell,
  SpellKind,
} from '../types.ts'
import {
  ABILITIES,
  DATA_VERSION,
  EMPTY_ACTION_ECONOMY,
  EMPTY_CONCENTRATION,
  EMPTY_CURRENCY,
  EMPTY_DEATH_SAVES,
  SKILLS,
  SPELL_SLOT_LEVELS,
  emptySpellSlots,
} from '../types.ts'

export type ValidateResult =
  | { ok: true; character: CharacterState }
  | { ok: false; errors: string[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

const SPELL_KINDS: SpellKind[] = ['cantrip', 'prepared', 'domain', 'other']

function parseSpell(raw: unknown, index: number, errors: string[]): Spell | null {
  if (!isRecord(raw)) {
    errors.push(`Spell ${index + 1} is not an object.`)
    return null
  }
  const kind = raw.kind
  if (typeof kind !== 'string' || !SPELL_KINDS.includes(kind as SpellKind)) {
    errors.push(`Spell ${index + 1} has an invalid category.`)
    return null
  }
  const name = asString(raw.name)
  if (!name.trim()) {
    errors.push(`Spell ${index + 1} is missing a name.`)
    return null
  }
  const locked = kind === 'domain' ? true : asBool(raw.locked, false)
  return {
    id: asString(raw.id, `spell-${index}`),
    name,
    level: Math.max(0, Math.min(9, Math.floor(asNumber(raw.level, 0)))),
    kind: kind as SpellKind,
    description: asString(raw.description),
    notes: asString(raw.notes),
    concentration: typeof raw.concentration === 'boolean' ? raw.concentration : null,
    ritual: typeof raw.ritual === 'boolean' ? raw.ritual : null,
    castingTime: asString(raw.castingTime),
    range: asString(raw.range),
    duration: asString(raw.duration),
    prepared: asBool(raw.prepared, kind === 'domain' || kind === 'cantrip'),
    locked,
  }
}

function ensureDomainSpells(spells: Spell[]): Spell[] {
  const defaults = createDefaultAdrik().spells.filter((s) => s.kind === 'domain')
  const byId = new Map(spells.map((s) => [s.id, s]))
  const next = spells.map((s) =>
    s.kind === 'domain' ? { ...s, locked: true, prepared: true } : s,
  )
  for (const domain of defaults) {
    if (!byId.has(domain.id) && !next.some((s) => s.kind === 'domain' && s.name === domain.name)) {
      next.push(domain)
    }
  }
  return next
}

/** Original Adrik saves, including incomplete v1 files. Never treat a named other character as Adrik. */
export function looksLikeAdrik(raw: Record<string, unknown>): boolean {
  const identity = isRecord(raw.identity) ? raw.identity : {}
  const name = typeof identity.name === 'string' ? identity.name.trim() : ''
  if (name === 'Adrik Frostbeard') return true
  if (name) return false
  return asNumber(raw.ac, 0) === 18 && asNumber(raw.maxHp, 0) === 38
}

export function parseCharacter(raw: unknown, errors: string[]): CharacterState | null {
  if (!isRecord(raw)) {
    errors.push('Character data is missing.')
    return null
  }
  const identityRaw = isRecord(raw.identity) ? raw.identity : {}
  const adrikSheet = looksLikeAdrik(raw)
  const fallback = adrikSheet
    ? createDefaultAdrik()
    : createBlankCharacter({
        name: asString(identityRaw.name, 'Unnamed character'),
        race: asString(identityRaw.race),
        className: asString(identityRaw.className),
        subclass: asString(identityRaw.subclass),
        level: Math.max(1, Math.min(20, Math.floor(asNumber(identityRaw.level, 1)))),
      })
  const abilitiesRaw = isRecord(raw.abilities) ? raw.abilities : {}
  const abilities = { ...fallback.abilities }
  for (const ability of ABILITIES) {
    abilities[ability] = Math.max(1, Math.min(30, Math.floor(asNumber(abilitiesRaw[ability], abilities[ability]))))
  }

  const savingRaw = isRecord(raw.savingThrowProficiency) ? raw.savingThrowProficiency : {}
  const savingThrowProficiency = { ...fallback.savingThrowProficiency }
  for (const ability of ABILITIES) {
    savingThrowProficiency[ability] = asBool(savingRaw[ability], savingThrowProficiency[ability])
  }

  const skillRaw = isRecord(raw.skillProficiency) ? raw.skillProficiency : {}
  const skillProficiency: Record<string, boolean> = { ...fallback.skillProficiency }
  for (const skill of SKILLS) {
    skillProficiency[skill.id] = asBool(skillRaw[skill.id], false)
  }

  const slotsRaw = isRecord(raw.spellSlots) ? raw.spellSlots : {}
  const spellSlots = emptySpellSlots()
  for (const level of SPELL_SLOT_LEVELS) {
    const fallbackRow = fallback.spellSlots[level] ?? { max: 0, used: 0 }
    const row = isRecord(slotsRaw[level]) ? slotsRaw[level] : {}
    const max = Math.max(0, Math.floor(asNumber(row.max, fallbackRow.max)))
    const used = Math.min(max, Math.max(0, Math.floor(asNumber(row.used, 0))))
    spellSlots[level] = { max, used }
  }

  const spells: Spell[] = []
  if (raw.spells !== undefined && !Array.isArray(raw.spells)) {
    errors.push('Spells must be a list.')
    return null
  }
  if (Array.isArray(raw.spells)) {
    raw.spells.forEach((item, i) => {
      const parsed = parseSpell(item, i, errors)
      if (parsed) spells.push(parsed)
    })
  } else {
    spells.push(...fallback.spells)
  }

  const overridesRaw = isRecord(raw.overrides) ? raw.overrides : {}
  const abilityModOverridesRaw = isRecord(raw.abilityModOverrides) ? raw.abilityModOverrides : {}
  const abilityModOverrides: Partial<Record<Ability, number>> = {}
  const abilityModFlags: Partial<Record<Ability, boolean>> = {}
  const flagsRaw = isRecord(overridesRaw.abilityMods) ? overridesRaw.abilityMods : {}
  for (const ability of ABILITIES) {
    if (typeof abilityModOverridesRaw[ability] === 'number') {
      abilityModOverrides[ability] = abilityModOverridesRaw[ability] as number
    }
    if (typeof flagsRaw[ability] === 'boolean') {
      abilityModFlags[ability] = flagsRaw[ability] as boolean
    }
  }

  const categories: EquipmentCategory[] = [
    'weapon',
    'armor',
    'shield',
    'wondrous',
    'consumable',
    'treasure',
    'other',
  ]
  if (raw.equipment !== undefined && !Array.isArray(raw.equipment)) {
    errors.push('Equipment must be a list.')
    return null
  }
  const equipment = Array.isArray(raw.equipment)
    ? raw.equipment
        .filter(isRecord)
        .map((item, i): Equipment => ({
          id: asString(item.id, `eq-${i}`),
          name: asString(item.name, 'Unnamed item'),
          description: asString(item.description),
          notes: asString(item.notes),
          equipped: asBool(item.equipped, false),
          magicalBonus: asNumber(item.magicalBonus, 0),
          category: categories.includes(item.category as EquipmentCategory)
            ? (item.category as EquipmentCategory)
            : 'other',
          damage: asString(item.damage),
          damageType: asString(item.damageType),
          attackBonusNote: asString(item.attackBonusNote),
          quantity: Math.max(0, Math.floor(asNumber(item.quantity, 1))),
          charges: Math.max(0, Math.floor(asNumber(item.charges, 0))),
          maxCharges: Math.max(0, Math.floor(asNumber(item.maxCharges, 0))),
          attunementRequired: asBool(item.attunementRequired, false),
          attuned: asBool(item.attuned, false),
        }))
    : fallback.equipment

  const extraWeapons = Array.isArray(raw.extraWeapons)
    ? raw.extraWeapons.filter(isRecord).map((item, i) => ({
        id: asString(item.id, `wpn-${i}`),
        name: asString(item.name, 'Weapon'),
        attackBonus: asString(item.attackBonus),
        damage: asString(item.damage),
        damageType: asString(item.damageType),
        magicalBonus: asNumber(item.magicalBonus, 0),
        notes: asString(item.notes),
      }))
    : []

  const conditions = Array.isArray(raw.conditions)
    ? raw.conditions.filter((c): c is string => typeof c === 'string')
    : []

  const maxHp = Math.max(1, Math.floor(asNumber(raw.maxHp, fallback.maxHp)))
  const warding = isRecord(raw.wardingFlare) ? raw.wardingFlare : {}
  const channel = isRecord(raw.channelDivinity) ? raw.channelDivinity : {}
  const hitDiceRaw = isRecord(raw.hitDice) ? raw.hitDice : {}
  const wardingMax = Math.max(0, Math.floor(asNumber(warding.max, fallback.wardingFlare.max)))
  const channelMax = Math.max(0, Math.floor(asNumber(channel.max, fallback.channelDivinity.max)))
  const parsedLevel = Math.max(1, Math.min(20, Math.floor(asNumber(identityRaw.level, fallback.identity.level))))
  const parsedClass = asString(identityRaw.className, fallback.identity.className)
  const hitMax = Math.max(0, Math.floor(asNumber(hitDiceRaw.max, fallback.hitDice.max || parsedLevel)))
  const hitDie = Math.max(4, Math.floor(asNumber(hitDiceRaw.die, fallback.hitDice.die || hitDieForClass(parsedClass))))

  const concentrationRaw = isRecord(raw.concentration) ? raw.concentration : {}
  const deathRaw = isRecord(raw.deathSaves) ? raw.deathSaves : {}
  const actionRaw = isRecord(raw.actionEconomy) ? raw.actionEconomy : {}
  const currencyRaw = isRecord(raw.currency) ? raw.currency : {}
  const journalRaw = isRecord(raw.journal) ? raw.journal : {}
  const progressionRaw = isRecord(raw.progression) ? raw.progression : {}
  const rechargeTypes: ResourceRecharge[] = ['short', 'long', 'dawn', 'manual']

  const effects: CombatEffect[] = Array.isArray(raw.effects)
    ? raw.effects.filter(isRecord).map((item, i) => ({
        id: asString(item.id, `fx-${i}`),
        name: asString(item.name, 'Effect'),
        notes: asString(item.notes),
        concentration: asBool(item.concentration, false),
        remainingTurns:
          item.remainingTurns === null || item.remainingTurns === undefined
            ? null
            : Math.max(0, Math.floor(asNumber(item.remainingTurns, 0))),
        expired: asBool(item.expired, false),
      }))
    : []

  const customResources: CustomResource[] = Array.isArray(raw.customResources)
    ? raw.customResources.filter(isRecord).map((item, i) => {
        const max = Math.max(0, Math.floor(asNumber(item.max, 1)))
        return {
          id: asString(item.id, `res-${i}`),
          name: asString(item.name, 'Resource'),
          max,
          used: Math.min(max, Math.max(0, Math.floor(asNumber(item.used, 0)))),
          recharge: rechargeTypes.includes(item.recharge as ResourceRecharge)
            ? (item.recharge as ResourceRecharge)
            : 'manual',
          notes: asString(item.notes),
        }
      })
    : []

  const sessions: JournalSession[] = Array.isArray(journalRaw.sessions)
    ? journalRaw.sessions.filter(isRecord).map((item, i) => ({
        id: asString(item.id, `session-${i}`),
        number: Math.max(1, Math.floor(asNumber(item.number, i + 1))),
        date: asString(item.date),
        summary: asString(item.summary),
        npcs: asString(item.npcs),
        locations: asString(item.locations),
        quests: asString(item.quests),
        discoveries: asString(item.discoveries),
        loot: asString(item.loot),
        mysteries: asString(item.mysteries),
        developments: asString(item.developments),
      }))
    : []

  const stringList = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : []

  let preparedSpellIds = stringList(raw.preparedSpellIds).filter((id) => !isDomainSpellId(id))
  let knownCantripIds = stringList(raw.knownCantripIds)
  if (!Array.isArray(raw.preparedSpellIds)) {
    preparedSpellIds = spells
      .filter((s) => s.kind === 'prepared' && s.prepared && s.level > 0)
      .map((s) => matchLibraryIdByName(s.name) ?? s.id)
      .filter((id) => !isDomainSpellId(id))
  }
  if (!Array.isArray(raw.knownCantripIds)) {
    const fromSheet = spells.filter((s) => s.kind === 'cantrip').map((s) => matchLibraryIdByName(s.name) ?? s.id)
    knownCantripIds = fromSheet.length ? fromSheet : fallback.knownCantripIds
  }

  const customLibrarySpells: LibrarySpell[] = Array.isArray(raw.customLibrarySpells)
    ? raw.customLibrarySpells.filter(isRecord).map((item, i) =>
        emptyLibrarySpell({
          id: asString(item.id, `custom-${i}`),
          name: asString(item.name, 'Custom spell'),
          level: Math.max(0, Math.min(9, Math.floor(asNumber(item.level, 1)))),
          school: asString(item.school),
          castingTime: asString(item.castingTime),
          range: asString(item.range),
          components: Array.isArray(item.components)
            ? item.components.filter((c): c is string => typeof c === 'string')
            : [],
          material: asString(item.material),
          duration: asString(item.duration),
          concentration: asBool(item.concentration, false),
          ritual: asBool(item.ritual, false),
          description: asString(item.description),
          higherLevel: asString(item.higherLevel),
          damageType: asString(item.damageType),
          attackType: asString(item.attackType),
          savingThrow: asString(item.savingThrow),
          saveEffect: asString(item.saveEffect),
          area: asString(item.area),
        }),
      )
    : []

  const spellNotesRaw = isRecord(raw.spellNotes) ? raw.spellNotes : {}
  const spellNotes: Record<string, string> = {}
  for (const [key, value] of Object.entries(spellNotesRaw)) {
    if (typeof value === 'string') spellNotes[key] = value
  }

  const history = Array.isArray(progressionRaw.history)
    ? progressionRaw.history.filter(isRecord).map((item) => ({
        level: Math.max(1, Math.floor(asNumber(item.level, 1))),
        date: asString(item.date),
        hpGained: Math.max(0, Math.floor(asNumber(item.hpGained, 0))),
        notes: asString(item.notes),
        asi: asString(item.asi),
        features: asString(item.features),
      }))
    : []

  let character: CharacterState = {
    version: DATA_VERSION,
    identity: {
      name: asString(identityRaw.name, fallback.identity.name),
      race: asString(identityRaw.race, fallback.identity.race),
      className: asString(identityRaw.className, fallback.identity.className),
      subclass: asString(identityRaw.subclass, fallback.identity.subclass),
      level: parsedLevel,
      deity: asString(identityRaw.deity, fallback.identity.deity),
      campaign: asString(identityRaw.campaign, fallback.identity.campaign),
      background: asString(identityRaw.background),
      alignment: asString(identityRaw.alignment),
      age: asString(identityRaw.age),
      height: asString(identityRaw.height),
      appearance: asString(identityRaw.appearance),
      personality: asString(identityRaw.personality, fallback.identity.personality),
      ideals: asString(identityRaw.ideals, fallback.identity.ideals),
      bonds: asString(identityRaw.bonds, fallback.identity.bonds),
      flaws: asString(identityRaw.flaws, fallback.identity.flaws),
      backstory: asString(identityRaw.backstory, fallback.identity.backstory),
      notes: asString(identityRaw.notes),
      motto: asString(identityRaw.motto, fallback.identity.motto),
      belief: asString(identityRaw.belief, fallback.identity.belief),
      concept: asString(identityRaw.concept, fallback.identity.concept),
    },
    abilities,
    abilityModOverrides,
    maxHp,
    currentHp: Math.min(maxHp, Math.max(0, Math.floor(asNumber(raw.currentHp, maxHp)))),
    tempHp: Math.max(0, Math.floor(asNumber(raw.tempHp, 0))),
    ac: Math.floor(asNumber(raw.ac, fallback.ac)),
    speed: Math.max(0, Math.floor(asNumber(raw.speed, fallback.speed))),
    initiativeOverride: asNullableNumber(raw.initiativeOverride),
    spellSaveDcOverride: asNullableNumber(raw.spellSaveDcOverride),
    spellAttackOverride: asNullableNumber(raw.spellAttackOverride),
    proficiencyOverride: asNullableNumber(raw.proficiencyOverride),
    overrides: {
      ac: asBool(overridesRaw.ac, fallback.overrides.ac),
      speed: asBool(overridesRaw.speed, fallback.overrides.speed),
      initiative: asBool(overridesRaw.initiative, false),
      spellSaveDc: asBool(overridesRaw.spellSaveDc, false),
      spellAttack: asBool(overridesRaw.spellAttack, false),
      proficiency: asBool(overridesRaw.proficiency, false),
      abilityMods: abilityModFlags,
    },
    savingThrowProficiency,
    skillProficiency,
    spells,
    preparedSpellIds,
    knownCantripIds,
    customLibrarySpells,
    spellNotes,
    spellSlots,
    wardingFlare: {
      max: wardingMax,
      used: Math.min(wardingMax, Math.max(0, Math.floor(asNumber(warding.used, 0)))),
    },
    channelDivinity: {
      max: channelMax,
      used: Math.min(channelMax, Math.max(0, Math.floor(asNumber(channel.used, 0)))),
    },
    hitDice: {
      die: hitDie,
      max: hitMax,
      used: Math.min(hitMax, Math.max(0, Math.floor(asNumber(hitDiceRaw.used, 0)))),
    },
    equipment,
    extraWeapons,
    conditions,
    conditionNotes: asString(raw.conditionNotes),
    concentration: {
      active: asBool(concentrationRaw.active, false),
      spellId: typeof concentrationRaw.spellId === 'string' ? concentrationRaw.spellId : null,
      spellName: asString(concentrationRaw.spellName),
      notes: asString(concentrationRaw.notes),
    },
    deathSaves: {
      successes: Math.min(3, Math.max(0, Math.floor(asNumber(deathRaw.successes, 0)))),
      failures: Math.min(3, Math.max(0, Math.floor(asNumber(deathRaw.failures, 0)))),
      stable: asBool(deathRaw.stable, false),
    },
    exhaustion: Math.min(6, Math.max(0, Math.floor(asNumber(raw.exhaustion, 0)))),
    actionEconomy: {
      action: asBool(actionRaw.action, EMPTY_ACTION_ECONOMY.action),
      bonusAction: asBool(actionRaw.bonusAction, EMPTY_ACTION_ECONOMY.bonusAction),
      reaction: asBool(actionRaw.reaction, EMPTY_ACTION_ECONOMY.reaction),
      movement: asBool(actionRaw.movement, EMPTY_ACTION_ECONOMY.movement),
      objectInteraction: asBool(actionRaw.objectInteraction, EMPTY_ACTION_ECONOMY.objectInteraction),
    },
    effects,
    currency: {
      cp: Math.max(0, Math.floor(asNumber(currencyRaw.cp, 0))),
      sp: Math.max(0, Math.floor(asNumber(currencyRaw.sp, 0))),
      ep: Math.max(0, Math.floor(asNumber(currencyRaw.ep, 0))),
      gp: Math.max(0, Math.floor(asNumber(currencyRaw.gp, 0))),
      pp: Math.max(0, Math.floor(asNumber(currencyRaw.pp, 0))),
    },
    customResources,
    journal: {
      storySoFar: asString(journalRaw.storySoFar),
      sessions,
    },
    progression: {
      mode: progressionRaw.mode === 'milestone' ? 'milestone' : 'xp',
      xp: Math.max(0, Math.floor(asNumber(progressionRaw.xp, 0))),
      milestoneNotes: asString(progressionRaw.milestoneNotes),
      history,
    },
  }

  if (isLightDomain(character)) {
    character = { ...character, spells: ensureDomainSpells(character.spells) }
  }

  return character
}

export function validateBackup(raw: unknown): ValidateResult {
  const errors: string[] = []
  if (raw == null) {
    return { ok: false, errors: ['The file is empty.'] }
  }
  if (!isRecord(raw)) {
    return { ok: false, errors: ['That file is not a valid Adrik Companion backup.'] }
  }

  const payload = isRecord(raw.character) ? raw.character : raw
  if (raw.app && raw.app !== 'adrik-companion' && raw.app !== 'adrik-table') {
    errors.push('This file does not look like an Adrik Table or Adrik Companion backup.')
  }
  const version = typeof raw.version === 'number' ? raw.version : payload.version
  if (typeof version === 'number' && version > DATA_VERSION) {
    errors.push(`Unsupported backup version (${String(version)}).`)
  }

  const character = parseCharacter(payload, errors)
  if (!character || errors.length) {
    return { ok: false, errors: errors.length ? errors : ['Could not read the character data.'] }
  }
  return { ok: true, character }
}

export function toBackup(character: CharacterState, savedAt: string): BackupFile {
  return {
    version: DATA_VERSION,
    savedAt,
    app: 'adrik-companion',
    character,
  }
}

export function migrateCharacter(character: CharacterState): CharacterState {
  return {
    ...character,
    version: DATA_VERSION,
    concentration: character.concentration ?? { ...EMPTY_CONCENTRATION },
    deathSaves: character.deathSaves ?? { ...EMPTY_DEATH_SAVES },
    exhaustion: character.exhaustion ?? 0,
    actionEconomy: character.actionEconomy ?? { ...EMPTY_ACTION_ECONOMY },
    effects: character.effects ?? [],
    currency: character.currency ?? { ...EMPTY_CURRENCY },
    customResources: character.customResources ?? [],
    journal: character.journal ?? { storySoFar: '', sessions: [] },
    progression: character.progression ?? { mode: 'xp', xp: 0, milestoneNotes: '', history: [] },
    preparedSpellIds: character.preparedSpellIds ?? [],
    knownCantripIds:
      character.knownCantripIds ??
      (isLightDomain(character) ? ['light', 'sacred-flame', 'thaumaturgy'] : []),
    customLibrarySpells: character.customLibrarySpells ?? [],
    spellNotes: character.spellNotes ?? {},
    spells: (isLightDomain(character) ? ensureDomainSpells(character.spells) : character.spells).map((s) =>
      isLightDomain(character) && DOMAIN_SPELL_IDS.includes(s.id as (typeof DOMAIN_SPELL_IDS)[number])
        ? { ...s, kind: 'domain' as const, locked: true, prepared: true }
        : s,
    ),
  }
}
