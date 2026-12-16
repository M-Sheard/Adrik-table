import { describe, expect, it } from 'vitest'
import { createDefaultAdrik } from '../data/defaults.ts'
import { EMPTY_CONCENTRATION } from '../types.ts'
import {
  applyDamage,
  applyDamageToCharacter,
  applyHeal,
  applyHealToCharacter,
  applyHitDieHeal,
  applyLongRest,
  applyShortRest,
  beginTurn,
  hitDieHealing,
  remainingSlots,
  restoreSpellSlot,
  spendSpellSlot,
  spendUse,
  startConcentration,
  wouldReplaceConcentration,
} from './resources.ts'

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
