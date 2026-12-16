import { describe, expect, it } from 'vitest'
import { createDefaultAdrik } from '../data/defaults.ts'
import { EMPTY_CONCENTRATION, EMPTY_DEATH_SAVES } from '../types.ts'
import {
  applyDamage,
  applyDamageToCharacter,
  applyDeathSave,
  applyDeathSaveToCharacter,
  applyHeal,
  applyHealToCharacter,
  applyHitDieHeal,
  applyLongRest,
  applyShortRest,
  applyTempHp,
  beginTurn,
  hitDieHealing,
  remainingSlots,
  restoreSpellSlot,
  spendSpellSlot,
  spendUse,
  startConcentration,
  wouldReplaceConcentration,
} from './resources.ts'
import { interpretDeathSave } from './dice.ts'
import { concentrationSaveDc } from './calculations.ts'

describe('hit points', () => {
  it('reduces current HP', () => {
    expect(applyDamage(38, 0, 10)).toEqual({ currentHp: 28, tempHp: 0, overflow: 0 })
  })

  it('temporary HP absorbs damage first', () => {
    expect(applyDamage(38, 8, 5)).toEqual({ currentHp: 38, tempHp: 3, overflow: 0 })
    expect(applyDamage(38, 8, 12)).toEqual({ currentHp: 34, tempHp: 0, overflow: 0 })
  })

  it('HP cannot go below 0', () => {
    expect(applyDamage(5, 0, 20)).toEqual({ currentHp: 0, tempHp: 0, overflow: 15 })
  })

  it('ordinary healing does not exceed maximum', () => {
    expect(applyHeal(30, 38, 20)).toBe(38)
    expect(applyHeal(38, 38, 4)).toBe(38)
  })
})

describe('spell slots', () => {
  const slots = createDefaultAdrik().spellSlots

  it('spends a slot without going below zero remaining', () => {
    let next = slots
    for (let i = 0; i < 10; i += 1) next = spendSpellSlot(next, 1)
    expect(next[1].used).toBe(4)
    expect(remainingSlots(next, 1)).toBe(0)
  })

  it('restores a slot without exceeding maximum', () => {
    const spent = spendSpellSlot(slots, 2)
    expect(remainingSlots(spent, 2)).toBe(2)
    const restored = restoreSpellSlot(restoreSpellSlot(restoreSpellSlot(spent, 2), 2), 2)
    expect(restored[2].used).toBe(0)
    expect(remainingSlots(restored, 2)).toBe(3)
  })
})

describe('class resources and rests', () => {
  it('Warding Flare cannot exceed 4 uses spent', () => {
    expect(spendUse(3, 4)).toBe(4)
    expect(spendUse(4, 4)).toBe(4)
  })

  it('short rest restores Channel Divinity only', () => {
    const spent = createDefaultAdrik()
    spent.channelDivinity.used = 1
    spent.wardingFlare.used = 2
    spent.spellSlots[1].used = 2
    const rested = applyShortRest(spent)
    expect(rested.channelDivinity.used).toBe(0)
    expect(rested.wardingFlare.used).toBe(2)
    expect(rested.spellSlots[1].used).toBe(2)
    expect(rested.identity.name).toBe('Adrik Frostbeard')
    expect(rested.spells).toEqual(spent.spells)
  })

  it('long rest restores slots, flare, channel, clears temp HP, and can restore HP', () => {
    const spent = createDefaultAdrik()
    spent.currentHp = 10
    spent.tempHp = 6
    spent.spellSlots[1].used = 4
    spent.spellSlots[3].used = 2
    spent.wardingFlare.used = 4
    spent.channelDivinity.used = 1
    spent.exhaustion = 2
    spent.equipment[0].notes = 'keep this'
    const rested = applyLongRest(spent, true)
    expect(rested.spellSlots[1].used).toBe(0)
    expect(rested.spellSlots[3].used).toBe(0)
    expect(rested.wardingFlare.used).toBe(0)
    expect(rested.channelDivinity.used).toBe(0)
    expect(rested.tempHp).toBe(0)
    expect(rested.currentHp).toBe(38)
    expect(rested.exhaustion).toBe(1)
    expect(rested.equipment[0].notes).toBe('keep this')
    expect(rested.spells).toEqual(spent.spells)
  })

  it('long rest does not drop concentration unless asked', () => {
    const spent = createDefaultAdrik()
    spent.concentration = { active: true, spellId: 'x', spellName: 'Faerie Fire', notes: '' }
    const kept = applyLongRest(spent, true, false)
    expect(kept.concentration.spellName).toBe('Faerie Fire')
    const dropped = applyLongRest(spent, true, true)
    expect(dropped.concentration).toEqual(EMPTY_CONCENTRATION)
  })
})

describe('hit dice healing', () => {
  it('adds Constitution modifier and never goes negative', () => {
    expect(hitDieHealing(5, 2)).toBe(7)
    expect(hitDieHealing(1, -2)).toBe(0)
  })

  it('spends a d8 and heals on a short rest spend', () => {
    const hurt = createDefaultAdrik()
    hurt.currentHp = 20
    const next = applyHitDieHeal(hurt, 6)
    expect(next.hitDice.used).toBe(1)
    expect(next.hitDice.max).toBe(5)
    expect(next.currentHp).toBe(28)
  })
})

describe('temporary HP (2014, no stacking)', () => {
  it('applies when there is none', () => {
    expect(applyTempHp(0, 8, 'replace')).toBe(8)
  })

  it('keeps the existing amount when asked', () => {
    expect(applyTempHp(10, 4, 'keep')).toBe(10)
    expect(applyTempHp(10, 20, 'keep')).toBe(10)
  })

  it('replaces with a lower or higher amount when asked', () => {
    expect(applyTempHp(10, 4, 'replace')).toBe(4)
    expect(applyTempHp(10, 20, 'replace')).toBe(20)
  })

  it('uses temporary HP before ordinary HP', () => {
    expect(applyDamage(38, 8, 5)).toEqual({ currentHp: 38, tempHp: 3, overflow: 0 })
  })
})

describe('death saves and damage at 0 HP', () => {
  it('starts death saves when reduced to 0', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 4
    const next = applyDamageToCharacter(adrik, 4)
    expect(next.currentHp).toBe(0)
    expect(next.deathSaves.failures).toBe(0)
  })

  it('adds a failure if already at 0', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 0
    const next = applyDamageToCharacter(adrik, 5)
    expect(next.deathSaves.failures).toBe(1)
  })

  it('resets death saves when healed above 0', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 0
    adrik.deathSaves = { successes: 2, failures: 1, stable: false }
    const next = applyHealToCharacter(adrik, 5)
    expect(next.currentHp).toBe(5)
    expect(next.deathSaves.successes).toBe(0)
    expect(next.deathSaves.failures).toBe(0)
  })

  it('treats a natural 20 as 1 HP and a cleared death-save track', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 0
    adrik.deathSaves = { successes: 1, failures: 1, stable: false }
    const next = applyDeathSaveToCharacter(adrik, interpretDeathSave([20], 20))
    expect(next.currentHp).toBe(1)
    expect(next.deathSaves).toEqual(EMPTY_DEATH_SAVES)
  })

  it('treats a natural 1 as two failures', () => {
    const saves = applyDeathSave(EMPTY_DEATH_SAVES, interpretDeathSave([1], 1))
    expect(saves.failures).toBe(2)
    expect(saves.successes).toBe(0)
  })

  it('stabilizes on three successes and dies on three failures', () => {
    let saves = EMPTY_DEATH_SAVES
    saves = applyDeathSave(saves, { kind: 'success', rolls: [12], result: 12 })
    saves = applyDeathSave(saves, { kind: 'success', rolls: [12], result: 12 })
    saves = applyDeathSave(saves, { kind: 'success', rolls: [12], result: 12 })
    expect(saves.stable).toBe(true)
    expect(saves.successes).toBe(3)
    const dead = applyDeathSave(EMPTY_DEATH_SAVES, { kind: 'critical-failure', rolls: [1], result: 1 })
    const dead2 = applyDeathSave(dead, { kind: 'failure', rolls: [5], result: 5 })
    expect(dead2.failures).toBe(3)
    expect(dead2.stable).toBe(false)
  })

  it('counts a critical hit at 0 HP as two failed death saves', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 0
    const next = applyDamageToCharacter(adrik, 4, { critical: true })
    expect(next.deathSaves.failures).toBe(2)
  })
})

describe('concentration save DC', () => {
  it('is at least 10 and half damage rounded down when higher', () => {
    expect(concentrationSaveDc(8)).toBe(10)
    expect(concentrationSaveDc(22)).toBe(11)
  })

  it('ends concentration when damage knocks the character out', () => {
    const adrik = createDefaultAdrik()
    adrik.currentHp = 4
    adrik.concentration = { active: true, spellId: 'a', spellName: 'Faerie Fire', notes: '' }
    const next = applyDamageToCharacter(adrik, 4)
    expect(next.currentHp).toBe(0)
    expect(next.concentration).toEqual(EMPTY_CONCENTRATION)
  })
})

describe('concentration', () => {
  it('does not replace an existing spell without an explicit replace flag', () => {
    const current = { active: true, spellId: 'a', spellName: 'Faerie Fire', notes: '' }
    const kept = startConcentration(current, { spellId: 'b', spellName: 'Hold Person' }, false)
    expect(kept.spellName).toBe('Faerie Fire')
    const replaced = startConcentration(current, { spellId: 'b', spellName: 'Hold Person' }, true)
    expect(replaced.spellName).toBe('Hold Person')
  })

  it('detects a conflicting concentration spell', () => {
    const adrik = createDefaultAdrik()
    adrik.concentration = { active: true, spellId: 'a', spellName: 'Faerie Fire', notes: '' }
    expect(wouldReplaceConcentration(adrik, 'b')).toBe(true)
    expect(wouldReplaceConcentration(adrik, 'a')).toBe(false)
  })
})

describe('turn tracker', () => {
  it('restores action economy including reaction', () => {
    const adrik = createDefaultAdrik()
    adrik.actionEconomy = {
      action: false,
      bonusAction: false,
      reaction: false,
      movement: false,
      objectInteraction: false,
    }
    adrik.effects = [
      { id: '1', name: 'Bless', notes: '', concentration: true, remainingTurns: 1, expired: false },
    ]
    const next = beginTurn(adrik)
    expect(next.actionEconomy.action).toBe(true)
    expect(next.actionEconomy.reaction).toBe(true)
    expect(next.effects[0].remainingTurns).toBe(0)
    expect(next.effects[0].expired).toBe(true)
  })
})
