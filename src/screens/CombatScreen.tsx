import { useState, type ReactNode } from 'react'
import { DiceRoller } from '../components/DiceRoller.tsx'
import { SpellDetail } from '../components/SpellDetail.tsx'
import { BigButton, Collapsible, Modal, OverrideBadge, Panel, Pip, TextInput } from '../components/ui.tsx'
import { resolveSpell } from '../data/spellLibrary.ts'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import {
  concentrationSaveDc,
  effectiveAbilityMod,
  effectiveAc,
  effectiveInitiative,
  effectiveMaxHp,
  effectiveProficiency,
  effectiveSpellAttack,
  effectiveSpellSaveDc,
  effectiveSpeed,
  formatMod,
  lightbringerAttackBonus,
  lightbringerDamageBonus,
  passivePerception,
  preparedSpellLimit,
  savingThrowBonus,
} from '../logic/calculations.ts'
import { interpretDeathSave, rollD20, rollWithBonus, type RollResult } from '../logic/dice.ts'
import { remainingSlots } from '../logic/resources.ts'
import { isLightDomain, isSpellcaster } from '../logic/identity.ts'
import { cantripCount, cantripLimit, domainSpells, preparedCount } from '../logic/spellbook.ts'
import type { Ability, ActionEconomy, LibrarySpell } from '../types.ts'
import { ABILITIES, ABILITY_LABELS, CONDITIONS, EXHAUSTION_EFFECTS, SPELL_SLOT_LEVELS } from '../types.ts'

const ACTION_KEYS: { key: keyof ActionEconomy; label: string }[] = [
  { key: 'action', label: 'Action' },
  { key: 'bonusAction', label: 'Bonus' },
  { key: 'reaction', label: 'Reaction' },
  { key: 'movement', label: 'Move' },
  { key: 'objectInteraction', label: 'Object' },
]

export function CombatScreen({ store }: { store: CharacterStore }) {
  const { state } = store
  const [amount, setAmount] = useState(1)
  const [tempAmount, setTempAmount] = useState(5)
  const [lastRoll, setLastRoll] = useState<RollResult | null>(null)
  const [effectName, setEffectName] = useState('')
  const [openSpell, setOpenSpell] = useState<LibrarySpell | null>(null)
  const [abilityModal, setAbilityModal] = useState<Ability | null>(null)
  const [feature, setFeature] = useState<null | 'flare' | 'channel'>(null)
  const [criticalHit, setCriticalHit] = useState(false)
  const [tempChoice, setTempChoice] = useState(false)
  const [concentrationCheck, setConcentrationCheck] = useState<number | null>(null)
  const maxHp = effectiveMaxHp(state)
  const hpRatio = maxHp > 0 ? state.currentHp / maxHp : 0
  const bar = hpRatio <= 0.25 ? 'hp-low' : hpRatio <= 0.5 ? 'hp-mid' : 'hp-ok'
  const lightbringer = state.equipment.find((e) => e.id === 'lightbringer')
  const dragonguard = state.equipment.find((e) => e.id === 'dragonguard')
  const shield = state.equipment.find((e) => e.id === 'shield')
  const dying = state.currentHp <= 0
  const prof = effectiveProficiency(state)
  const flareLeft = state.wardingFlare.max - state.wardingFlare.used
  const channelLeft = state.channelDivinity.max - state.channelDivinity.used
  const prepared = state.preparedSpellIds
    .map((id) => resolveSpell(state, id))
    .filter((spell): spell is LibrarySpell => Boolean(spell))
  const domain = domainSpells(state)
  const cantrips = state.knownCantripIds
    .map((id) => resolveSpell(state, id))
    .filter((spell): spell is LibrarySpell => Boolean(spell))

  return (
    <div className="space-y-4">
      <header className="px-1">
        <h1 className="text-3xl text-[var(--ink)]">{state.identity.name}</h1>
        <p className="text-[var(--muted)]">
          {state.identity.race} · Level {state.identity.level} {state.identity.className} · {state.identity.subclass}
        </p>
        <p className="text-sm text-[var(--gold)]">Proficiency {formatMod(prof)}</p>
      </header>

      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6a563d]">Hit points</p>
            <p className="font-[Palatino,Georgia,serif] text-5xl leading-none">
              {state.currentHp}
              <span className="text-2xl text-[#6a563d]">/{maxHp}</span>
            </p>
            <p className="mt-1 text-sm">Temporary HP: {state.tempHp}</p>
          </div>
          {store.canUndo ? (
            <BigButton tone="ink" className="w-auto max-w-[10rem] shrink-0" onClick={store.undoLast}>
              Undo last change
            </BigButton>
          ) : null}
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#d8c7a4]">
          <div className={`h-full ${bar}`} style={{ width: `${Math.max(0, Math.min(100, hpRatio * 100))}%` }} />
        </div>
        {state.currentHp === 0 || hpRatio <= 0.25 ? (
          <p className="mt-2 text-sm font-semibold text-[#8a2420]">
            {state.currentHp === 0
              ? `${state.identity.name} is at 0 hit points.`
              : 'Hit points are low.'}
          </p>
        ) : null}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="AC" value={String(effectiveAc(state))} note={<OverrideBadge overridden={state.overrides.ac} />} />
          <Stat label="Speed" value={`${effectiveSpeed(state)} ft`} />
          <Stat label="Initiative" value={formatMod(effectiveInitiative(state))} />
        </div>
        {state.overrides.ac ? (
          <p className="mt-2 text-sm panel-muted">
            Confirmed AC {state.ac}. Gear calculates as {store.acInfo.total} ({store.acInfo.breakdown.join(', ')}).
          </p>
        ) : null}

        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#6a563d]">Damage or heal amount</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[1, 2, 5, 10].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setAmount(n)}
              className={`min-h-12 rounded-xl border ${
                amount === n ? 'border-[#8a3b12] bg-[#e07a32] text-[#1a120c]' : 'border-[#c9b17a] bg-[#f7efdc]'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="mt-2">
          <TextInput type="number" value={amount} onChange={(v) => setAmount(Number(v) || 0)} />
        </div>
        {state.concentration.active ? (
          <p className="mt-2 text-sm">
            If this damage is taken while concentrating, Constitution save DC {concentrationSaveDc(amount)} (2014: 10 or
            half the damage). The app does not roll or decide the save for you.
          </p>
        ) : null}
        {dying ? (
          <label className="mt-2 flex min-h-12 items-center gap-2 text-sm">
            <input type="checkbox" checked={criticalHit} onChange={(e) => setCriticalHit(e.target.checked)} />
            Critical hit (two failed death saves at 0 HP)
          </label>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton
            tone="danger"
            disabled={amount <= 0}
            onClick={() => {
              const result = store.damage(amount, { critical: dying && criticalHit })
              setCriticalHit(false)
              if (result.concentrationDc != null) setConcentrationCheck(result.concentrationDc)
            }}
          >
            Take damage
          </BigButton>
          <BigButton tone="ok" disabled={amount <= 0} onClick={() => store.heal(amount)}>
            Heal
          </BigButton>
        </div>
        <div className="mt-2">
          <BigButton tone="gold" onClick={store.fullHeal}>
            Full heal
          </BigButton>
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#6a563d]">Temporary hit points</p>
        <p className="text-sm panel-muted">2014: temporary HP do not stack. Keep the current amount or replace it.</p>
        <TextInput type="number" value={tempAmount} onChange={(v) => setTempAmount(Number(v) || 0)} />
        <div className="mt-2">
          <BigButton
            tone="ink"
            disabled={tempAmount <= 0}
            onClick={() => {
              if (state.tempHp > 0) setTempChoice(true)
              else store.addTempHp(tempAmount, 'replace')
            }}
          >
            Gain temporary HP
          </BigButton>
        </div>
      </Panel>

      {dying ? <DeathSavesPanel store={store} onRoll={setLastRoll} /> : null}

      {isSpellcaster(state) || SPELL_SLOT_LEVELS.some((level) => state.spellSlots[level].max > 0) ? (
      <Panel>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl">Spell slots</h2>
          <span className="text-sm">
            Prepared {preparedCount(state)}/{preparedSpellLimit(state)}
          </span>
        </div>
        <div className="mt-3 space-y-3">
          {SPELL_SLOT_LEVELS.filter((level) => state.spellSlots[level].max > 0).map((level) => {
            const remaining = remainingSlots(state.spellSlots, level)
            const row = state.spellSlots[level]
            return (
              <div key={level}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>Level {level}</span>
                  <span>
                    {remaining}/{row.max}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: row.max }, (_, i) => (
                    <Pip
                      key={i}
                      filled={i < remaining}
                      label={i < remaining ? `Spend a level ${level} slot` : `Restore a level ${level} slot`}
                      onClick={() => (i < remaining ? store.spendSlot(level) : store.restoreSlot(level))}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </Panel>
      ) : null}

      <Panel>
        <h2 className="text-xl">Ability scores</h2>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {ABILITIES.map((ability) => {
            const score = state.abilities[ability]
            const mod = effectiveAbilityMod(state, ability)
            return (
              <button
                key={ability}
                type="button"
                onClick={() => setAbilityModal(ability)}
                className="panel min-h-20 p-2 text-center"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6a563d]">{ABILITY_LABELS[ability]}</p>
                <p className="text-xl">{score}</p>
                <p className="text-sm">{formatMod(mod)}</p>
              </button>
            )
          })}
        </div>
      </Panel>

      <Panel>
        <h2 className="text-xl">Saving throws</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {ABILITIES.map((ability) => {
            const bonus = savingThrowBonus(state, ability)
            const proficient = state.savingThrowProficiency[ability]
            return (
              <BigButton
                key={ability}
                tone={proficient ? 'gold' : 'ink'}
                onClick={() =>
                  setLastRoll(rollWithBonus(bonus, 'normal', Math.random, `${ABILITY_LABELS[ability]} save`))
                }
              >
                {ABILITY_LABELS[ability]} {formatMod(bonus)}
                {proficient ? ' · Prof' : ''}
              </BigButton>
            )
          })}
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Proficiency" value={formatMod(prof)} />
        {isSpellcaster(state) ? (
          <Stat label="Spell save DC" value={String(effectiveSpellSaveDc(state))} />
        ) : null}
        {isSpellcaster(state) ? (
          <Stat label="Spell attack" value={formatMod(effectiveSpellAttack(state))} />
        ) : null}
        <Stat label="Passive Perception" value={String(passivePerception(state))} />
        {lightbringer ? (
          <Stat
            label={lightbringer.name}
            value={`${formatMod(lightbringerAttackBonus(state))} / ${lightbringer.damage}${formatMod(lightbringerDamageBonus(state))}`}
          />
        ) : null}
      </div>
      <p className="px-1 text-xs text-[var(--muted)]">
        Passive Perception is 10 + Wisdom modifier
        {state.skillProficiency.perception ? ' + proficiency' : ' (Perception proficiency unconfirmed)'}.
      </p>
      {lastRoll ? (
        <p className="panel p-3 font-[Palatino,Georgia,serif] text-3xl">
          {lastRoll.total}
          <span className="block text-sm font-sans font-normal panel-muted">{lastRoll.detail}</span>
        </p>
      ) : null}

      {state.wardingFlare.max > 0 || state.channelDivinity.max > 0 ? (
      <Panel>
        <h2 className="text-xl">Class resources</h2>
        <div className="mt-3 grid gap-3">
          {state.wardingFlare.max > 0 ? (
          <div className="rounded-lg border border-[#c9b17a] p-3">
            <p className="text-lg font-semibold">Warding Flare {flareLeft}/{state.wardingFlare.max}</p>
            <p className="text-sm panel-muted">Reaction · long rest</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <BigButton tone="ember" disabled={flareLeft <= 0} onClick={store.spendFlare}>
                Use
              </BigButton>
              <BigButton tone="ink" onClick={() => setFeature('flare')}>
                What it does
              </BigButton>
            </div>
          </div>
          ) : null}
          {state.channelDivinity.max > 0 ? (
          <div className="rounded-lg border border-[#c9b17a] p-3">
            <p className="text-lg font-semibold">Channel Divinity {channelLeft}/{state.channelDivinity.max}</p>
            <p className="text-sm panel-muted">Short or long rest</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <BigButton tone="ember" disabled={channelLeft <= 0} onClick={store.spendChannel}>
                Expend
              </BigButton>
              <BigButton tone="ink" onClick={() => setFeature('channel')}>
                What it does
              </BigButton>
            </div>
          </div>
          ) : null}
        </div>
      </Panel>
      ) : null}

      <Panel>
        <h2 className="text-xl">Concentration and effects</h2>
        {state.concentration.active ? (
          <>
            <p className="text-lg font-semibold">{state.concentration.spellName || 'Concentrating'}</p>
            <p className="text-sm">If damaged, Constitution save DC 10 or half the damage, whichever is higher.</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <BigButton
                tone="gold"
                onClick={() =>
                  setLastRoll(
                    rollWithBonus(savingThrowBonus(state, 'con'), 'normal', Math.random, 'Constitution (concentration)'),
                  )
                }
              >
                Roll concentration save
              </BigButton>
              <BigButton tone="danger" onClick={store.dropConcentration}>
                Drop concentration
              </BigButton>
            </div>
          </>
        ) : (
          <p className="text-sm panel-muted">Not concentrating.</p>
        )}
        {state.effects.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            {state.effects.map((effect) => (
              <li key={effect.id}>
                {effect.name}
                {effect.expired ? ' (expired)' : ''}
                {effect.remainingTurns != null ? ` · ${effect.remainingTurns} turns` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm panel-muted">No extra tracked effects.</p>
        )}
        {state.conditions.length ? (
          <p className="mt-2 text-sm">Conditions: {state.conditions.join(', ')}</p>
        ) : (
          <p className="mt-2 text-sm panel-muted">No conditions.</p>
        )}
      </Panel>

      <Panel>
        <h2 className="text-xl">Attacks and armour</h2>
        {lightbringer ? (
          <>
            <h3 className="mt-1 text-2xl">{lightbringer.name}</h3>
            <p className="text-sm">
              Attack {formatMod(lightbringerAttackBonus(state))} · Damage {lightbringer.damage}
              {formatMod(lightbringerDamageBonus(state))} {lightbringer.damageType} · Magical +{lightbringer.magicalBonus}
            </p>
            <p className="mt-2 text-sm">{lightbringer.description}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <BigButton
                tone="ember"
                onClick={() =>
                  setLastRoll(rollWithBonus(lightbringerAttackBonus(state), 'normal', Math.random, lightbringer.name))
                }
              >
                Roll attack
              </BigButton>
              {isLightDomain(state) ? (
                <BigButton
                  tone="ink"
                  onClick={() =>
                    setLastRoll(rollWithBonus(effectiveSpellAttack(state), 'normal', Math.random, 'Spell attack'))
                  }
                >
                  Spell attack
                </BigButton>
              ) : null}
            </div>
          </>
        ) : null}
        {state.extraWeapons.map((weapon) => (
          <div key={weapon.id} className="mt-3">
            <h3 className="text-xl">{weapon.name}</h3>
            <p className="text-sm">
              Attack {weapon.attackBonus} · {weapon.damage} {weapon.damageType}
            </p>
          </div>
        ))}
        {!lightbringer && state.extraWeapons.length === 0 ? (
          <p className="text-sm panel-muted">No weapons on this sheet yet. Add them on the Character tab.</p>
        ) : null}
        {dragonguard ? (
          <p className="mt-3 text-sm">
            <strong>{dragonguard.name}</strong> {dragonguard.equipped ? '(equipped)' : '(unequipped)'}. {dragonguard.description}
          </p>
        ) : null}
        {shield ? (
          <p className="mt-2 text-sm">
            <strong>{shield.name}</strong> {shield.equipped ? '(equipped)' : '(unequipped)'}. {shield.description}
          </p>
        ) : null}
      </Panel>

      {cantrips.length || domain.length || prepared.length || isLightDomain(state) ? (
      <Panel>
        <h2 className="text-xl">Prepared spell shortcuts</h2>
        <p className="text-sm panel-muted">
          Prepared {preparedCount(state)}/{preparedSpellLimit(state)} · Cantrips {cantripCount(state)}/{cantripLimit(state)}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...cantrips, ...domain, ...prepared].map((spell) => (
            <button
              key={spell.id}
              type="button"
              onClick={() => setOpenSpell(spell)}
              className="min-h-11 rounded-full border border-[#c9b17a] bg-[#f7efdc] px-3 text-sm"
            >
              {spell.name}
              {spell.concentration ? ' · C' : ''}
            </button>
          ))}
        </div>
        {prepared.length === 0 && isLightDomain(state) ? (
          <p className="mt-2 text-sm panel-muted">No ordinary prepared spells yet. Choose them on the Spells tab.</p>
        ) : null}
      </Panel>
      ) : null}

      <Collapsible title="This turn">
        <BigButton tone="gold" onClick={store.newTurn}>
          New turn
        </BigButton>
        <p className="text-sm panel-muted">Restores action, bonus action, reaction, movement and object interaction.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {ACTION_KEYS.map((item) => {
            const available = state.actionEconomy[item.key]
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={!available}
                onClick={() => store.toggleAction(item.key)}
                className={`min-h-14 rounded-xl border px-1 text-sm font-semibold ${
                  available ? 'border-[#a07d2c] bg-[#d4b45a] text-[#24190f]' : 'border-[#8a6a32] bg-[#4a4034] text-[#e6d7b8]'
                }`}
              >
                {item.label}
                <span className="block text-xs font-normal">{available ? 'Ready' : 'Used'}</span>
              </button>
            )
          })}
        </div>
      </Collapsible>

      <Collapsible title="Conditions">
        <div className="flex flex-wrap gap-2">
          {CONDITIONS.map((name) => {
            const on = state.conditions.includes(name)
            return (
              <button
                key={name}
                type="button"
                onClick={() => store.toggleCondition(name)}
                aria-pressed={on}
                className={`min-h-11 rounded-full px-3 text-sm ${
                  on ? 'bg-[#c44532] text-white' : 'bg-[#f7efdc] border border-[#c9b17a]'
                }`}
              >
                {name}
              </button>
            )
          })}
        </div>
        <label className="mt-3 block text-sm">
          Other effects
          <textarea
            className="mt-1 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc] p-2"
            rows={2}
            value={state.conditionNotes}
            onChange={(e) => store.patch((current) => ({ ...current, conditionNotes: e.target.value }))}
          />
        </label>
      </Collapsible>

      <Collapsible title="Temporary effects" badge={String(state.effects.length)}>
        {state.effects.map((effect) => (
          <div key={effect.id} className="rounded-lg border border-[#c9b17a] p-3">
            <p className="font-semibold">{effect.name}{effect.expired ? ' · expired' : ''}</p>
            <BigButton tone="danger" onClick={() => store.removeEffect(effect.id)}>
              Remove
            </BigButton>
          </div>
        ))}
        <TextInput value={effectName} onChange={setEffectName} placeholder="Effect name" />
        <BigButton
          tone="ink"
          onClick={() => {
            if (!effectName.trim()) return
            store.addEffect({
              id: crypto.randomUUID(),
              name: effectName.trim(),
              notes: '',
              concentration: false,
              remainingTurns: null,
              expired: false,
            })
            setEffectName('')
          }}
        >
          Add effect
        </BigButton>
      </Collapsible>

      <Collapsible title="Exhaustion" badge={`${state.exhaustion}/6`}>
        <p className="text-sm panel-muted">
          The app tracks the exhaustion level. Disadvantage and speed changes are not applied automatically. Hit point
          maximum is halved at level 4.
        </p>
        <p className="text-sm">{EXHAUSTION_EFFECTS[state.exhaustion]}</p>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {[0, 1, 2, 3, 4, 5, 6].map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => store.setExhaustion(level)}
              className={`min-h-11 rounded-lg border ${
                state.exhaustion === level ? 'bg-[#e07a32]' : 'border-[#c9b17a] bg-[#f7efdc]'
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </Collapsible>

      <Collapsible title="Dice and checks">
        <DiceRoller store={store} last={lastRoll} onRoll={setLastRoll} />
      </Collapsible>

      {openSpell ? <SpellDetail spell={openSpell} store={store} onClose={() => setOpenSpell(null)} /> : null}

      {abilityModal ? (
        <Modal title={ABILITY_LABELS[abilityModal]} onClose={() => setAbilityModal(null)}>
          <p className="mb-3 text-sm">
            Score {state.abilities[abilityModal]} ({formatMod(effectiveAbilityMod(state, abilityModal))}).
            Save {formatMod(savingThrowBonus(state, abilityModal))}
            {state.savingThrowProficiency[abilityModal] ? ' (proficient)' : ''}.
          </p>
          <div className="grid gap-2">
            <BigButton
              onClick={() => {
                setLastRoll(
                  rollWithBonus(effectiveAbilityMod(state, abilityModal), 'normal', Math.random, ABILITY_LABELS[abilityModal]),
                )
                setAbilityModal(null)
              }}
            >
              Ability check
            </BigButton>
            <BigButton
              tone="ink"
              onClick={() => {
                setLastRoll(
                  rollWithBonus(
                    savingThrowBonus(state, abilityModal),
                    'normal',
                    Math.random,
                    `${ABILITY_LABELS[abilityModal]} save`,
                  ),
                )
                setAbilityModal(null)
              }}
            >
              Saving throw
            </BigButton>
          </div>
        </Modal>
      ) : null}

      {feature === 'flare' ? (
        <Modal title="Warding Flare" onClose={() => setFeature(null)}>
          <p className="text-sm">
            When attacked by a creature the cleric can see within 30 feet, {state.identity.name} can use a reaction to
            impose disadvantage on the attack roll. Restores on a long rest.
          </p>
        </Modal>
      ) : null}
      {tempChoice ? (
        <Modal title="Temporary hit points" onClose={() => setTempChoice(false)}>
          <p className="mb-3 text-sm">
            {state.identity.name} already has {state.tempHp} temporary HP. 2014 rules: keep that amount, or replace it
            with {tempAmount}. They do not add together.
          </p>
          <div className="grid gap-2">
            <BigButton
              onClick={() => {
                store.addTempHp(tempAmount, 'keep')
                setTempChoice(false)
              }}
            >
              Keep {state.tempHp}
            </BigButton>
            <BigButton
              tone="ink"
              onClick={() => {
                store.addTempHp(tempAmount, 'replace')
                setTempChoice(false)
              }}
            >
              Replace with {tempAmount}
            </BigButton>
          </div>
        </Modal>
      ) : null}

      {concentrationCheck != null ? (
        <Modal title="Concentration" onClose={() => setConcentrationCheck(null)}>
          <p className="mb-3 text-sm">
            {state.identity.name} took damage while concentrating. Make a Constitution saving throw, DC{' '}
            {concentrationCheck}. The app does not decide the result.
          </p>
          <div className="grid gap-2">
            <BigButton
              onClick={() => {
                setLastRoll(
                  rollWithBonus(savingThrowBonus(state, 'con'), 'normal', Math.random, 'Constitution (concentration)'),
                )
              }}
            >
              Roll Constitution save
            </BigButton>
            <BigButton tone="ok" onClick={() => setConcentrationCheck(null)}>
              Saved — keep concentrating
            </BigButton>
            <BigButton
              tone="danger"
              onClick={() => {
                store.dropConcentration()
                setConcentrationCheck(null)
              }}
            >
              Failed — drop concentration
            </BigButton>
          </div>
        </Modal>
      ) : null}

      {feature === 'channel' ? (
        <Modal title="Channel Divinity" onClose={() => setFeature(null)}>
          <p className="text-sm">
            One use per short or long rest at this level. Radiance of the Dawn and Turn Undead are on the Features tab.
            Opening this does not spend the use.
          </p>
        </Modal>
      ) : null}
    </div>
  )
}

function DeathSavesPanel({
  store,
  onRoll,
}: {
  store: CharacterStore
  onRoll: (roll: RollResult) => void
}) {
  const { state } = store
  return (
    <Panel>
      <h2 className="text-2xl">Death saves</h2>
      {state.deathSaves.failures >= 3 ? (
        <p className="text-sm font-semibold text-[#8a2420]">
          Three failures — {state.identity.name} is dead unless something changes this.
        </p>
      ) : state.deathSaves.stable ? (
        <p className="text-sm font-semibold">Stable at 0 hit points.</p>
      ) : (
        <p className="text-sm">Three successes to stabilize. A natural 1 is two failures; a 20 returns 1 HP.</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3 text-center">
        <div>
          <p className="text-xs uppercase tracking-wide">Successes</p>
          <p className="text-3xl">{state.deathSaves.successes}/3</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide">Failures</p>
          <p className="text-3xl">{state.deathSaves.failures}/3</p>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <BigButton
          onClick={() => {
            const { rolls, result } = rollD20('normal')
            const outcome = interpretDeathSave(rolls, result)
            store.recordDeathSave(outcome)
            onRoll({
              expression: 'Death save',
              mode: 'normal',
              dice: rolls.map((value) => ({ sides: 20, value })),
              modifier: 0,
              total: result,
              detail: `${outcome.kind.replace('-', ' ')} (${result})`,
            })
          }}
        >
          Roll death save
        </BigButton>
        <BigButton tone="ink" onClick={store.resetDeathSaves}>
          Reset
        </BigButton>
      </div>
    </Panel>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="panel p-3 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6a563d]">{label}</p>
      <p className="font-[Palatino,Georgia,serif] text-2xl leading-tight">{value}</p>
      {note}
    </div>
  )
}
