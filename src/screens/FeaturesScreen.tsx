import { useState } from 'react'
import { BigButton, Modal, Panel, Pip, TextInput } from '../components/ui.tsx'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import { destroyUndeadCr, effectiveAbilityMod, effectiveSpellSaveDc, formatMod } from '../logic/calculations.ts'
import { rollFormula } from '../logic/dice.ts'
import { hitDieHealing } from '../logic/resources.ts'
import { isLightDomain } from '../logic/identity.ts'

export function FeaturesScreen({ store }: { store: CharacterStore }) {
  const { state } = store
  const [rest, setRest] = useState<null | 'short' | 'long'>(null)
  const [endConcentration, setEndConcentration] = useState(false)
  const [hitDieRoll, setHitDieRoll] = useState(5)
  const [lastHitDie, setLastHitDie] = useState<string | null>(null)
  const flareLeft = state.wardingFlare.max - state.wardingFlare.used
  const channelLeft = state.channelDivinity.max - state.channelDivinity.used
  const dc = effectiveSpellSaveDc(state)
  const conMod = effectiveAbilityMod(state, 'con')
  const diceLeft = state.hitDice.max - state.hitDice.used

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl">Features</h1>
        <p className="text-[var(--muted)]">
          {state.identity.className || 'Class'} {state.identity.level}
          {state.identity.subclass ? ` · ${state.identity.subclass}` : ''} · 2014 rules
        </p>
      </header>

      {state.wardingFlare.max > 0 ? (
      <Panel>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-2xl">Warding Flare</h2>
            <p className="text-sm font-semibold">Reaction · {flareLeft}/{state.wardingFlare.max} uses left</p>
          </div>
        </div>
        <p className="mt-2 text-sm">
          When attacked by a creature the cleric can see within 30 feet, {state.identity.name} can use a reaction to impose
          disadvantage on the attack roll.
        </p>
        <p className="mt-1 text-sm panel-muted">Restores on a long rest. Wisdom modifier uses ({state.wardingFlare.max}).</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Array.from({ length: state.wardingFlare.max }, (_, i) => (
            <Pip
              key={i}
              filled={i < flareLeft}
              label={i < flareLeft ? 'Expend Warding Flare' : 'Restore Warding Flare'}
              onClick={() => {
                if (i < flareLeft) store.spendFlare()
                else store.restoreFlare()
              }}
            />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton tone="ember" disabled={flareLeft <= 0} onClick={store.spendFlare}>
            Use reaction
          </BigButton>
          <BigButton tone="ink" disabled={state.wardingFlare.used <= 0} onClick={store.restoreFlare}>
            Restore one
          </BigButton>
        </div>
      </Panel>
      ) : null}

      {state.channelDivinity.max > 0 ? (
      <>
      <Panel>
        <h2 className="text-2xl">Channel Divinity</h2>
        <p className="text-sm font-semibold">
          {channelLeft}/{state.channelDivinity.max} use left · restores on a short or long rest
        </p>
        <div className="mt-3 flex gap-2">
          <Pip
            filled={channelLeft > 0}
            label={channelLeft > 0 ? 'Expend Channel Divinity' : 'Restore Channel Divinity'}
            onClick={() => {
              if (channelLeft > 0) store.spendChannel()
              else store.restoreChannel()
            }}
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton tone="ember" disabled={channelLeft <= 0} onClick={store.spendChannel}>
            Expend Channel Divinity
          </BigButton>
          <BigButton tone="ink" disabled={state.channelDivinity.used <= 0} onClick={store.restoreChannel}>
            Restore
          </BigButton>
        </div>
      </Panel>

      {isLightDomain(state) ? (
      <Panel>
        <h2 className="text-2xl">Radiance of the Dawn</h2>
        <p className="text-sm font-semibold">Channel Divinity option · Action</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>30 ft radius</li>
          <li>Constitution saving throw, DC {dc}</li>
          <li>2d10 + {state.identity.level} radiant damage (level)</li>
          <li>Half damage on a successful save</li>
          <li>Magical darkness is dispelled as described by the feature</li>
        </ul>
        <p className="mt-2 text-sm panel-muted">
          Opening this panel does not spend Channel Divinity. Spend it with the control above when you use the feature.
        </p>
        <BigButton
          tone="ember"
          disabled={channelLeft <= 0}
          onClick={store.spendChannel}
        >
          I used Radiance of the Dawn (spend Channel Divinity)
        </BigButton>
      </Panel>
      ) : null}
      </>
      ) : null}

      {state.identity.className.toLowerCase() === 'cleric' ? (
      <Panel>
        <h2 className="text-2xl">Destroy Undead</h2>
        <p className="text-sm">
          At Cleric level {state.identity.level}, undead of CR {destroyUndeadCr(state.identity.level)} or lower that
          fail the Turn Undead saving throw are destroyed.
        </p>
      </Panel>
      ) : null}

      <Panel>
        <h2 className="text-2xl">Rest</h2>
        <p className="text-sm panel-muted">Rests do not change prepared spells, equipment, or notes.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton tone="gold" onClick={() => setRest('short')}>
            Short rest
          </BigButton>
          <BigButton tone="ember" onClick={() => setRest('long')}>
            Long rest
          </BigButton>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold">
            Hit Dice {diceLeft}/{state.hitDice.max} d{state.hitDice.die} remaining
          </p>
          <p className="text-sm panel-muted">
            Short rest: each spent die heals 1d{state.hitDice.die} {formatMod(conMod)} (Constitution). Average{' '}
            {Math.floor(state.hitDice.die / 2) + 1}
            {formatMod(conMod)}.
          </p>
          <label className="mt-2 block text-sm">
            Die result (before Constitution)
            <TextInput type="number" value={hitDieRoll} onChange={(v) => setHitDieRoll(Number(v) || 0)} />
          </label>
          {lastHitDie ? <p className="mt-1 text-sm">{lastHitDie}</p> : null}
          <div className="mt-2 grid grid-cols-1 gap-2">
            <BigButton
              tone="ok"
              disabled={diceLeft <= 0}
              onClick={() => {
                const roll = rollFormula(1, state.hitDice.die, 0)
                store.spendHitDieAndHeal(roll.total)
                setLastHitDie(`Rolled ${roll.detail}. Healed ${hitDieHealing(roll.total, conMod)} HP.`)
              }}
            >
              Roll 1d{state.hitDice.die}{formatMod(conMod)} and heal
            </BigButton>
            <BigButton
              tone="ink"
              disabled={diceLeft <= 0}
              onClick={() => {
                store.spendHitDieAndHeal(hitDieRoll)
                setLastHitDie(`Entered ${hitDieRoll}. Healed ${hitDieHealing(hitDieRoll, conMod)} HP.`)
              }}
            >
              Spend die with this result
            </BigButton>
            <BigButton tone="ink" onClick={store.restoreHitDie}>
              Restore a Hit Die
            </BigButton>
          </div>
        </div>
      </Panel>

      {rest === 'short' ? (
        <Modal title="Short rest" onClose={() => setRest(null)}>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
            {state.channelDivinity.max > 0 ? <li>Restore Channel Divinity</li> : null}
            <li>Do not restore spell slots</li>
            {state.wardingFlare.max > 0 ? <li>Do not restore Warding Flare</li> : null}
            <li>Hit Dice stay as they are until you spend them below</li>
            <li>Custom resources that recharge on a short rest are restored. Manual-only trackers are left alone.</li>
          </ul>
          <BigButton
            onClick={() => {
              store.shortRest()
              setRest(null)
            }}
          >
            Take a short rest
          </BigButton>
        </Modal>
      ) : null}

      {rest === 'long' ? (
        <Modal title="Long rest" onClose={() => setRest(null)}>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
            <li>Restore all spell slots</li>
            {state.wardingFlare.max > 0 ? <li>Restore Warding Flare</li> : null}
            {state.channelDivinity.max > 0 ? <li>Restore Channel Divinity</li> : null}
            <li>Temporary HP becomes 0</li>
            <li>Current HP becomes maximum HP if you choose full HP</li>
            <li>Regain half of total Hit Dice (minimum 1)</li>
            <li>Reduce exhaustion by 1</li>
            <li>Restore custom resources that recharge on a long rest or at dawn. Manual-only trackers stay spent.</li>
            <li>Prepared spells, equipment and notes stay as they are</li>
            <li>Concentration is not dropped unless you tick the box</li>
          </ul>
          <label className="mb-3 flex min-h-12 items-center gap-2 text-sm">
            <input type="checkbox" checked={endConcentration} onChange={(e) => setEndConcentration(e.target.checked)} />
            End concentration
          </label>
          <div className="grid gap-2">
            <BigButton
              onClick={() => {
                store.longRest(true, endConcentration)
                setRest(null)
              }}
            >
              Long rest and full HP
            </BigButton>
            <BigButton
              tone="ink"
              onClick={() => {
                store.longRest(false, endConcentration)
                setRest(null)
              }}
            >
              Long rest, keep current HP
            </BigButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
