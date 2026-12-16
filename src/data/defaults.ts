import { hitDieForClass } from '../logic/identity.ts'
import type { CharacterState, Equipment, Identity, Spell } from '../types.ts'
import {
  DATA_VERSION,
  EMPTY_ACTION_ECONOMY,
  EMPTY_CONCENTRATION,
  EMPTY_CURRENCY,
  EMPTY_DEATH_SAVES,
  SKILLS,
  emptySpellSlots,
} from '../types.ts'

function skillProficiency(): Record<string, boolean> {
  const map: Record<string, boolean> = {}
  for (const skill of SKILLS) map[skill.id] = false
  return map
}

function spell(partial: Pick<Spell, 'id' | 'name' | 'level' | 'kind'> & Partial<Spell>): Spell {
  const kind = partial.kind
  const base: Spell = {
    id: partial.id,
    name: partial.name,
    level: partial.level,
    kind,
    description: partial.description ?? '',
    notes: partial.notes ?? '',
    concentration: partial.concentration ?? null,
    ritual: partial.ritual ?? null,
    castingTime: partial.castingTime ?? '',
    range: partial.range ?? '',
    duration: partial.duration ?? '',
    prepared: partial.prepared ?? (kind === 'domain' || kind === 'cantrip'),
    locked: kind === 'domain' ? true : Boolean(partial.locked),
  }
  return base
}

function gear(
  item: Omit<Equipment, 'quantity' | 'charges' | 'maxCharges' | 'attunementRequired' | 'attuned'> &
    Partial<Pick<Equipment, 'quantity' | 'charges' | 'maxCharges' | 'attunementRequired' | 'attuned'>>,
): Equipment {
  return {
    quantity: 1,
    charges: 0,
    maxCharges: 0,
    attunementRequired: false,
    attuned: false,
    ...item,
  }
}

const equipment: Equipment[] = [
  gear({
    id: 'lightbringer',
    name: 'Lightbringer',
    category: 'weapon',
    equipped: true,
    magicalBonus: 1,
    damage: '1d6',
    damageType: 'bludgeoning',
    attackBonusNote: '+1 weapon attack bonus, +1 damage bonus',
    description:
      'Magical +1 mace. Base damage 1d6 bludgeoning. Emits bright light in a 20 ft radius and dim light for an additional 20 ft.',
    notes: '',
  }),
  gear({
    id: 'dragonguard',
    name: 'Dragonguard',
    category: 'armor',
    equipped: true,
    magicalBonus: 1,
    damage: '',
    damageType: '',
    attackBonusNote: '',
    description:
      'Magical +1 breastplate. Base breastplate AC 14 + Dexterity modifier (maximum +2). Advantage on saving throws against dragon breath weapons.',
    notes: '',
  }),
  gear({
    id: 'shield',
    name: 'Shield',
    category: 'shield',
    equipped: true,
    magicalBonus: 0,
    damage: '',
    damageType: '',
    attackBonusNote: '',
    description: '+2 AC.',
    notes: '',
  }),
  gear({
    id: 'boots-striding',
    name: 'Boots of Striding and Springing',
    category: 'wondrous',
    equipped: true,
    magicalBonus: 0,
    damage: '',
    damageType: '',
    attackBonusNote: '',
    description:
      'Walking speed becomes 30 ft if it would otherwise be lower. Jumping distance is tripled.',
    notes: '',
  }),
]

export const DOMAIN_SPELL_IDS = [
  'domain-burning-hands',
  'domain-faerie-fire',
  'domain-flaming-sphere',
  'domain-scorching-ray',
  'domain-daylight',
  'domain-fireball',
] as const

export function createDefaultAdrik(): CharacterState {
  return {
    version: DATA_VERSION,
    identity: {
      name: 'Adrik Frostbeard',
      race: 'Hill Dwarf',
      className: 'Cleric',
      subclass: 'Light Domain',
      level: 5,
      deity: 'Pelor',
      campaign: 'Lost Mine of Phandelver (completed)',
      background: '',
      alignment: '',
      age: '',
      height: '',
      appearance: '',
      personality:
        'Abrupt, blunt, and suspicious of authority. Fond of swearing and insulting people. More sociable and humorous around trusted companions. Fiercely loyal. Capable of warmth, though he rarely expresses it openly. Enjoys a good ale and a lively tavern. Prefers mercy where possible but will not hesitate when necessary. Dislikes pompous people, hypocrisy, empty promises and abuse of power.',
      ideals:
        'Light should expose injustice. The powerful should protect the vulnerable. Actions matter more than declarations. Compassion must sometimes be accompanied by the willingness to confront threats.',
      bonds: 'He still has family but rarely sees them. Fiercely loyal to trusted companions.',
      flaws:
        'Distrust of authority and powerful people. He does not hate all authority; he distrusts people who abuse their power and can sometimes misjudge legitimate leadership.',
      backstory:
        'Adrik was raised in a traditional dwarven family that valued loyalty, duty, resilience and hard work. He joined a dwarven military force and became a reliable soldier. He eventually refused an unjust order from a superior. This damaged his reputation and caused him to leave military service. He later found purpose through Pelor, whose ideals of light, healing, protection and confronting injustice resonated with him. He originally followed the Life Domain but came to believe that healing alone was not enough. He adopted the Light Domain, believing that compassion must sometimes be accompanied by the willingness to confront threats. His faith is personal. He does not blindly follow religious authority or institutions. He believes that powerful people should protect the vulnerable and that actions matter more than declarations. The exact military incident and family members remain unspecified.',
      notes: '',
      motto: 'Stand firm.',
      belief:
        'The light does not exist to make the darkness comfortable. It exists to reveal it.',
      concept:
        'A former dwarven soldier who left military service after refusing an unjust order. He now follows Pelor, believing that light should expose injustice and that the powerful should protect the vulnerable.',
    },
    abilities: { str: 14, dex: 8, con: 15, int: 10, wis: 18, cha: 12 },
    abilityModOverrides: {},
    maxHp: 38,
    currentHp: 38,
    tempHp: 0,
    ac: 18,
    speed: 30,
    initiativeOverride: null,
    spellSaveDcOverride: null,
    spellAttackOverride: null,
    proficiencyOverride: null,
    overrides: {
      ac: true,
      speed: true,
      initiative: false,
      spellSaveDc: false,
      spellAttack: false,
      proficiency: false,
      abilityMods: {},
    },
    savingThrowProficiency: {
      str: false,
      dex: false,
      con: false,
      int: false,
      wis: true,
      cha: true,
    },
    skillProficiency: skillProficiency(),
    spells: [
      spell({ id: 'cantrip-light', name: 'Light', level: 0, kind: 'cantrip' }),
      spell({ id: 'cantrip-sacred-flame', name: 'Sacred Flame', level: 0, kind: 'cantrip' }),
      spell({ id: 'cantrip-thaumaturgy', name: 'Thaumaturgy', level: 0, kind: 'cantrip' }),
      spell({
        id: 'domain-burning-hands',
        name: 'Burning Hands',
        level: 1,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'domain-faerie-fire',
        name: 'Faerie Fire',
        level: 1,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'domain-flaming-sphere',
        name: 'Flaming Sphere',
        level: 2,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'domain-scorching-ray',
        name: 'Scorching Ray',
        level: 2,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'domain-daylight',
        name: 'Daylight',
        level: 3,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'domain-fireball',
        name: 'Fireball',
        level: 3,
        kind: 'domain',
        notes: 'Always prepared. Light Domain. Does not count against prepared cleric spells.',
      }),
      spell({
        id: 'hist-aid',
        name: 'Aid',
        level: 2,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-hold-person',
        name: 'Hold Person',
        level: 2,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-guiding-bolt',
        name: 'Guiding Bolt',
        level: 1,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-healing-word',
        name: 'Healing Word',
        level: 1,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-command',
        name: 'Command',
        level: 1,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-prayer-of-healing',
        name: 'Prayer of Healing',
        level: 2,
        kind: 'other',
        prepared: false,
        notes: 'Historical: used at level 3. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-bless',
        name: 'Bless',
        level: 1,
        kind: 'other',
        prepared: false,
        notes:
          'Historical always-prepared (previous domain). Not a current Light Domain spell. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-cure-wounds',
        name: 'Cure Wounds',
        level: 1,
        kind: 'other',
        prepared: false,
        notes:
          'Historical always-prepared (previous domain). Not a current Light Domain spell. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-lesser-restoration',
        name: 'Lesser Restoration',
        level: 2,
        kind: 'other',
        prepared: false,
        notes:
          'Historical always-prepared (previous domain). Not a current Light Domain spell. Not confirmed as currently prepared.',
      }),
      spell({
        id: 'hist-spiritual-weapon',
        name: 'Spiritual Weapon',
        level: 2,
        kind: 'other',
        prepared: false,
        notes:
          'Historical always-prepared (previous domain). Not a current Light Domain spell. Not confirmed as currently prepared.',
      }),
    ],
    spellSlots: {
      ...emptySpellSlots(),
      1: { max: 4, used: 0 },
      2: { max: 3, used: 0 },
      3: { max: 2, used: 0 },
    },
    wardingFlare: { max: 4, used: 0 },
    channelDivinity: { max: 1, used: 0 },
    hitDice: { die: 8, max: 5, used: 0 },
    equipment: structuredClone(equipment),
    extraWeapons: [],
    conditions: [],
    conditionNotes: '',
    preparedSpellIds: [],
    knownCantripIds: ['light', 'sacred-flame', 'thaumaturgy'],
    customLibrarySpells: [],
    spellNotes: {},
    concentration: { ...EMPTY_CONCENTRATION },
    deathSaves: { ...EMPTY_DEATH_SAVES },
    exhaustion: 0,
    actionEconomy: { ...EMPTY_ACTION_ECONOMY },
    effects: [],
    currency: { ...EMPTY_CURRENCY },
    customResources: [],
    journal: { storySoFar: '', sessions: [] },
    progression: { mode: 'xp', xp: 0, milestoneNotes: '', history: [] },
  }
}

export type NewCharacterDraft = {
  name: string
  race: string
  className: string
  subclass: string
  level: number
}

function emptyIdentity(): Identity {
  return {
    name: '',
    race: '',
    className: '',
    subclass: '',
    level: 1,
    deity: '',
    campaign: '',
    background: '',
    alignment: '',
    age: '',
    height: '',
    appearance: '',
    personality: '',
    ideals: '',
    bonds: '',
    flaws: '',
    backstory: '',
    notes: '',
    motto: '',
    belief: '',
    concept: '',
  }
}

/** Empty sheet for a new character. Does not copy Adrik’s personal data. */
export function createBlankCharacter(draft: NewCharacterDraft): CharacterState {
  const level = Math.max(1, Math.min(20, Math.floor(draft.level) || 1))
  const hitDie = hitDieForClass(draft.className)
  return {
    version: DATA_VERSION,
    identity: {
      ...emptyIdentity(),
      name: draft.name.trim() || 'Unnamed character',
      race: draft.race.trim(),
      className: draft.className.trim(),
      subclass: draft.subclass.trim(),
      level,
    },
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    abilityModOverrides: {},
    maxHp: hitDie,
    currentHp: hitDie,
    tempHp: 0,
    ac: 10,
    speed: 30,
    initiativeOverride: null,
    spellSaveDcOverride: null,
    spellAttackOverride: null,
    proficiencyOverride: null,
    overrides: {
      ac: false,
      speed: false,
      initiative: false,
      spellSaveDc: false,
      spellAttack: false,
      proficiency: false,
      abilityMods: {},
    },
    savingThrowProficiency: {
      str: false,
      dex: false,
      con: false,
      int: false,
      wis: false,
      cha: false,
    },
    skillProficiency: skillProficiency(),
    spells: [],
    spellSlots: emptySpellSlots(),
    wardingFlare: { max: 0, used: 0 },
    channelDivinity: { max: 0, used: 0 },
    hitDice: { die: hitDie, max: level, used: 0 },
    equipment: [],
    extraWeapons: [],
    conditions: [],
    conditionNotes: '',
    preparedSpellIds: [],
    knownCantripIds: [],
    customLibrarySpells: [],
    spellNotes: {},
    concentration: { ...EMPTY_CONCENTRATION },
    deathSaves: { ...EMPTY_DEATH_SAVES },
    exhaustion: 0,
    actionEconomy: { ...EMPTY_ACTION_ECONOMY },
    effects: [],
    currency: { ...EMPTY_CURRENCY },
    customResources: [],
    journal: { storySoFar: '', sessions: [] },
    progression: { mode: 'xp', xp: 0, milestoneNotes: '', history: [] },
  }
}
