import { describe, expect, it } from 'vitest'
import { createDefaultAdrik } from '../data/defaults.ts'
import { toBackup, validateBackup } from './validate.ts'

describe('backup import', () => {
  it('accepts a valid export', () => {
    const backup = toBackup(createDefaultAdrik(), new Date().toISOString())
    const result = validateBackup(backup)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.character.identity.name).toBe('Adrik Frostbeard')
      expect(result.character.ac).toBe(18)
    }
  })

  it('rejects invalid JSON shapes', () => {
    expect(validateBackup(null).ok).toBe(false)
    expect(validateBackup('adrik').ok).toBe(false)
    expect(validateBackup({ app: 'other-app', character: 3 }).ok).toBe(false)
  })

  it('rejects spells that are not a list', () => {
    const backup = toBackup(createDefaultAdrik(), new Date().toISOString())
    const broken = { ...backup, character: { ...backup.character, spells: 'fireball' } }
    const result = validateBackup(broken)
    expect(result.ok).toBe(false)
  })

  it('migrates a version 1 backup and fills new trackers', () => {
    const v1 = {
      version: 1,
      savedAt: '2026-01-01T00:00:00.000Z',
      app: 'adrik-companion',
      character: {
        identity: { name: 'Adrik Frostbeard', level: 5 },
        abilities: { str: 14, dex: 8, con: 15, int: 10, wis: 18, cha: 12 },
        maxHp: 38,
        currentHp: 22,
        ac: 18,
        spells: [{ id: 'hist-aid', name: 'Aid', level: 2, kind: 'other' }],
        spellSlots: { 1: { max: 4, used: 1 }, 2: { max: 3, used: 0 }, 3: { max: 2, used: 0 } },
      },
    }
    const result = validateBackup(v1)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.character.currentHp).toBe(22)
      expect(result.character.concentration.active).toBe(false)
      expect(result.character.deathSaves.successes).toBe(0)
      expect(result.character.journal.sessions).toEqual([])
      expect(result.character.currency.gp).toBe(0)
      expect(result.character.spellSlots[4].max).toBe(0)
    }
  })

  it('includes journal and inventory extras in a round-trip backup', () => {
    const adrik = createDefaultAdrik()
    adrik.journal.storySoFar = 'Phandelver is done.'
    adrik.currency.gp = 12
    const backup = toBackup(adrik, new Date().toISOString())
    const result = validateBackup(backup)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.character.journal.storySoFar).toBe('Phandelver is done.')
      expect(result.character.currency.gp).toBe(12)
    }
  })

  it('keeps an empty fighter sheet empty', () => {
    const backup = {
      version: 3,
      savedAt: '2026-12-16T00:00:00.000Z',
      app: 'adrik-table',
      character: {
        identity: { name: 'Bram', race: 'Human', className: 'Fighter', subclass: 'Champion', level: 3 },
        abilities: { str: 16, dex: 14, con: 15, int: 8, wis: 10, cha: 10 },
        maxHp: 28,
        currentHp: 28,
        ac: 16,
        spells: [],
        equipment: [],
        spellSlots: {},
        wardingFlare: { max: 0, used: 0 },
        channelDivinity: { max: 0, used: 0 },
        hitDice: { die: 10, max: 3, used: 0 },
      },
    }
    const result = validateBackup(backup)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.character.identity.name).toBe('Bram')
      expect(result.character.equipment).toEqual([])
      expect(result.character.spells).toEqual([])
      expect(result.character.wardingFlare.max).toBe(0)
      expect(result.character.hitDice.die).toBe(10)
    }
  })

  it('keeps Light Domain spells locked after import', () => {
    const backup = toBackup(createDefaultAdrik(), new Date().toISOString())
    backup.character.spells = backup.character.spells.filter((s) => s.kind !== 'domain')
    const result = validateBackup(backup)
    expect(result.ok).toBe(true)
    if (result.ok) {
      const domain = result.character.spells.filter((s) => s.kind === 'domain')
      expect(domain).toHaveLength(6)
      expect(domain.every((s) => s.locked)).toBe(true)
    }
  })
})
