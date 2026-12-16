export const DATA_VERSION = 3 as const

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Ability = (typeof ABILITIES)[number]

export const SPELL_SLOT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export type SpellSlotLevel = (typeof SPELL_SLOT_LEVELS)[number]

export type SpellKind = 'cantrip' | 'prepared' | 'domain' | 'other'

export type Spell = {
  id: string
  name: string
  level: number
  kind: SpellKind
  description: string
  notes: string
  concentration: boolean | null
  ritual: boolean | null
  castingTime: string
  range: string
  duration: string
  prepared: boolean
  locked: boolean
}

export type LibrarySpell = {
  id: string
  name: string
  level: number
  school: string
  castingTime: string
  range: string
  components: string[]
  material: string
  duration: string
  concentration: boolean
  ritual: boolean
  description: string
  higherLevel: string
  damageType: string
  attackType: string
  savingThrow: string
  saveEffect: string
  area: string
  healAtSlot: Record<string, string>
  damageAtSlot: Record<string, string>
  damageAtCharacterLevel: Record<string, string>
}

export type EquipmentCategory =
  | 'weapon'
  | 'armor'
  | 'shield'
  | 'wondrous'
  | 'consumable'
  | 'treasure'
  | 'other'

export type Equipment = {
  id: string
  name: string
  description: string
  notes: string
  equipped: boolean
  magicalBonus: number
  category: EquipmentCategory
  damage: string
  damageType: string
  attackBonusNote: string
  quantity: number
  charges: number
  maxCharges: number
  attunementRequired: boolean
  attuned: boolean
}

export type ExtraWeapon = {
  id: string
  name: string
  attackBonus: string
  damage: string
  damageType: string
  magicalBonus: number
  notes: string
}

export type SpellSlots = Record<SpellSlotLevel, { max: number; used: number }>

export type Overrides = {
  ac: boolean
  speed: boolean
  initiative: boolean
  spellSaveDc: boolean
  spellAttack: boolean
  proficiency: boolean
  abilityMods: Partial<Record<Ability, boolean>>
}

export type Identity = {
  name: string
  race: string
  className: string
  subclass: string
  level: number
  deity: string
  campaign: string
  background: string
  alignment: string
  age: string
  height: string
  appearance: string
  personality: string
  ideals: string
  bonds: string
  flaws: string
  backstory: string
  notes: string
  motto: string
  belief: string
  concept: string
}

export type Concentration = {
  active: boolean
  spellId: string | null
  spellName: string
  notes: string
}

export type DeathSaves = {
  successes: number
  failures: number
  stable: boolean
}

export type ActionEconomy = {
  action: boolean
  bonusAction: boolean
  reaction: boolean
  movement: boolean
  objectInteraction: boolean
}

export type CombatEffect = {
  id: string
  name: string
  notes: string
  concentration: boolean
  remainingTurns: number | null
  expired: boolean
}

export type Currency = {
  cp: number
  sp: number
  ep: number
  gp: number
  pp: number
}

export type ResourceRecharge = 'short' | 'long' | 'dawn' | 'manual'

export type CustomResource = {
  id: string
  name: string
  max: number
  used: number
  recharge: ResourceRecharge
  notes: string
}

export type JournalSession = {
  id: string
  number: number
  date: string
  summary: string
  npcs: string
  locations: string
  quests: string
  discoveries: string
  loot: string
  mysteries: string
  developments: string
}

export type Journal = {
  storySoFar: string
  sessions: JournalSession[]
}

export type ProgressionMode = 'xp' | 'milestone'

export type LevelRecord = {
  level: number
  date: string
  hpGained: number
  notes: string
  asi: string
  features: string
}

export type Progression = {
  mode: ProgressionMode
  xp: number
  milestoneNotes: string
  history: LevelRecord[]
}

export type CharacterState = {
  version: typeof DATA_VERSION
  identity: Identity
  abilities: Record<Ability, number>
  abilityModOverrides: Partial<Record<Ability, number>>
  maxHp: number
  currentHp: number
  tempHp: number
  ac: number
  speed: number
  initiativeOverride: number | null
  spellSaveDcOverride: number | null
  spellAttackOverride: number | null
  proficiencyOverride: number | null
  overrides: Overrides
  savingThrowProficiency: Record<Ability, boolean>
  skillProficiency: Record<string, boolean>
  spells: Spell[]
  preparedSpellIds: string[]
  knownCantripIds: string[]
  customLibrarySpells: LibrarySpell[]
  spellNotes: Record<string, string>
  spellSlots: SpellSlots
  wardingFlare: { max: number; used: number }
  channelDivinity: { max: number; used: number }
  hitDice: { die: number; max: number; used: number }
  equipment: Equipment[]
  extraWeapons: ExtraWeapon[]
  conditions: string[]
  conditionNotes: string
  concentration: Concentration
  deathSaves: DeathSaves
  exhaustion: number
  actionEconomy: ActionEconomy
  effects: CombatEffect[]
  currency: Currency
  customResources: CustomResource[]
  journal: Journal
  progression: Progression
}

export type BackupFile = {
  version: number
  savedAt: string
  app: 'adrik-companion'
  character: CharacterState
}

export const ABILITY_LABELS: Record<Ability, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
}

export const SKILLS: { id: string; name: string; ability: Ability }[] = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal-handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight-of-hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' },
]

export const CONDITIONS = [
  'Blinded',
  'Charmed',
  'Deafened',
  'Frightened',
  'Grappled',
  'Incapacitated',
  'Invisible',
  'Paralyzed',
  'Petrified',
  'Poisoned',
  'Prone',
  'Restrained',
  'Stunned',
  'Unconscious',
] as const

export const EXHAUSTION_EFFECTS = [
  'No exhaustion.',
  'Disadvantage on ability checks.',
  'Speed halved.',
  'Disadvantage on attack rolls and saving throws.',
  'Hit point maximum halved.',
  'Speed reduced to 0.',
  'Death.',
] as const

export const EMPTY_ACTION_ECONOMY: ActionEconomy = {
  action: true,
  bonusAction: true,
  reaction: true,
  movement: true,
  objectInteraction: true,
}

export const EMPTY_CONCENTRATION: Concentration = {
  active: false,
  spellId: null,
  spellName: '',
  notes: '',
}

export const EMPTY_DEATH_SAVES: DeathSaves = {
  successes: 0,
  failures: 0,
  stable: false,
}

export const EMPTY_CURRENCY: Currency = {
  cp: 0,
  sp: 0,
  ep: 0,
  gp: 0,
  pp: 0,
}

export function emptySpellSlots(): SpellSlots {
  return {
    1: { max: 0, used: 0 },
    2: { max: 0, used: 0 },
    3: { max: 0, used: 0 },
    4: { max: 0, used: 0 },
    5: { max: 0, used: 0 },
    6: { max: 0, used: 0 },
    7: { max: 0, used: 0 },
    8: { max: 0, used: 0 },
    9: { max: 0, used: 0 },
  }
}

/** 2014 Player’s Handbook rules. Do not mix with 2024 unless the user picks another ruleset. */
export const RULESET_2014_5E = 'dnd-5e-2014' as const
export type RulesetId = typeof RULESET_2014_5E

export const LIBRARY_FORMAT = 'adrik-companion-library' as const
export const LIBRARY_FORMAT_VERSION = 1 as const
export const ADRIK_LOCAL_ID = 'local-adrik-frostbeard' as const

/**
 * Envelope around one CharacterState. Phase 1 defines this so later work can
 * store many characters without changing the sheet itself.
 */
export type CharacterRecord = {
  id: string
  ownerUserId: string | null
  ruleset: RulesetId
  schemaVersion: number
  createdAt: string
  updatedAt: string
  archived: boolean
  state: CharacterState
}

export type LocalCharacterLibrary = {
  format: typeof LIBRARY_FORMAT
  formatVersion: typeof LIBRARY_FORMAT_VERSION
  activeCharacterId: string
  characters: CharacterRecord[]
}
