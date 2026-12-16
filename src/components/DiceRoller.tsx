import { useState } from 'react'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import { isSpellcaster } from '../logic/identity.ts'
import {
  effectiveAbilityMod,
  effectiveSpellAttack,
  formatMod,
  lightbringerAttackBonus,
  savingThrowBonus,
  skillBonus,
} from '../logic/calculations.ts'
import type { DiceMode, RollResult } from '../logic/dice.ts'
import { rollFormula, rollWithBonus } from '../logic/dice.ts'
import { ABILITIES, ABILITY_LABELS, SKILLS } from '../types.ts'
import { BigButton, Panel } from './ui.tsx'

const DICE = [4, 6, 8, 10, 12, 20, 100]

export function DiceRoller({
  store,
  last,
  onRoll,
}: {
  store: CharacterStore
  last: RollResult | null
  onRoll: (result: RollResult) => void
}) {
  const { state } = store
  const [mode, setMode] = useState<DiceMode>('normal')
  const [sides, setSides] = useState(20)
  const [count, setCount] = useState(1)
  const [modifier, setModifier] = useState(0)

  function rollCustom() {
    if (sides === 20 && count === 1) {
      onRoll(rollWithBonus(modifier, mode, Math.random, 'd20'))
      return
    }
    onRoll(rollFormula(count, sides, modifier))
  }

  return (
    <Panel>
      <p className="text-xs font-semibold uppercase tracking-wide text-[#6a563d]">Dice</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(['normal', 'advantage', 'disadvantage'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setMode(item)}
            className={`min-h-11 rounded-xl border text-sm ${
              mode === item ? 'border-[#8a3b12] bg-[#e07a32] text-[#1a120c]' : 'border-[#c9b17a] bg-[#f7efdc]'
            }`}
          >
            {item === 'normal' ? 'Normal' : item === 'advantage' ? 'Advantage' : 'Disadvantage'}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {DICE.map((die) => (
          <button
            key={die}
            type="button"
            onClick={() => setSides(die)}
            className={`min-h-11 min-w-11 rounded-xl border ${
              sides === die ? 'bg-[#d4b45a]' : 'border-[#c9b17a] bg-[#f7efdc]'
            }`}
          >
            d{die}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <label>
          Dice
          <input
            type="number"
            className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc] px-3"
            value={count}
            onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
          />
        </label>
        <label>
          Modifier
          <input
            type="number"
            className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc] px-3"
            value={modifier}
            onChange={(e) => setModifier(Number(e.target.value) || 0)}
          />
        </label>
      </div>
      <div className="mt-2">
        <BigButton onClick={rollCustom}>Roll {count}d{sides}</BigButton>
      </div>
      {last ? (
        <p className="mt-3 font-[Palatino,Georgia,serif] text-3xl">
          {last.total}
          <span className="block text-sm font-sans font-normal panel-muted">{last.detail}</span>
        </p>
      ) : (
        <p className="mt-3 text-sm panel-muted">No roll yet this session.</p>
      )}

      <h3 className="mt-4 text-lg">Ability checks</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {ABILITIES.map((ability) => {
          const bonus = effectiveAbilityMod(state, ability)
          return (
            <BigButton
              key={ability}
              tone="ink"
              onClick={() => onRoll(rollWithBonus(bonus, mode, Math.random, ABILITY_LABELS[ability]))}
            >
              {ABILITY_LABELS[ability]} {formatMod(bonus)}
            </BigButton>
          )
        })}
      </div>

      <h3 className="mt-4 text-lg">Saving throws</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {ABILITIES.map((ability) => {
          const bonus = savingThrowBonus(state, ability)
          return (
            <BigButton
              key={ability}
              tone="ink"
              onClick={() => onRoll(rollWithBonus(bonus, mode, Math.random, `${ABILITY_LABELS[ability]} save`))}
            >
              {ABILITY_LABELS[ability]} {formatMod(bonus)}
            </BigButton>
          )
        })}
      </div>

      <h3 className="mt-4 text-lg">Attacks</h3>
      <div className="mt-2 grid gap-2">
        {state.equipment.some((item) => item.id === 'lightbringer') ? (
          <BigButton
            tone="ember"
            onClick={() =>
              onRoll(rollWithBonus(lightbringerAttackBonus(state), mode, Math.random, 'Lightbringer'))
            }
          >
            Lightbringer {formatMod(lightbringerAttackBonus(state))}
          </BigButton>
        ) : null}
        {isSpellcaster(state) ? (
          <BigButton
            tone="ink"
            onClick={() => onRoll(rollWithBonus(effectiveSpellAttack(state), mode, Math.random, 'Spell attack'))}
          >
            Spell attack {formatMod(effectiveSpellAttack(state))}
          </BigButton>
        ) : null}
        {state.extraWeapons.map((weapon) => {
          const parsed = Number(weapon.attackBonus)
          const bonus = Number.isFinite(parsed) ? parsed : 0
          return (
            <BigButton
              key={weapon.id}
              tone="ink"
              onClick={() => onRoll(rollWithBonus(bonus, mode, Math.random, weapon.name))}
            >
              {weapon.name} {weapon.attackBonus || formatMod(bonus)}
            </BigButton>
          )
        })}
      </div>

      <details className="mt-3">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">Skill checks</summary>
        <div className="mt-2 grid grid-cols-1 gap-2">
          {SKILLS.map((skill) => {
            const bonus = skillBonus(state, skill.id)
            return (
              <BigButton
                key={skill.id}
                tone="ink"
                onClick={() => onRoll(rollWithBonus(bonus, mode, Math.random, skill.name))}
              >
                {skill.name} {formatMod(bonus)}
              </BigButton>
            )
          })}
        </div>
      </details>
    </Panel>
  )
}
