export type DiceMode = 'normal' | 'advantage' | 'disadvantage'

export type DieRoll = {
  sides: number
  value: number
}

export type RollResult = {
  expression: string
  mode: DiceMode
  dice: DieRoll[]
  modifier: number
  total: number
  detail: string
}

export type Rng = () => number

export function rollDie(sides: number, rng: Rng = Math.random): number {
  const n = Math.max(1, Math.floor(sides) || 1)
  return Math.floor(rng() * n) + 1
}

export function rollDice(count: number, sides: number, rng: Rng = Math.random): DieRoll[] {
  const n = Math.max(1, Math.floor(count) || 1)
  return Array.from({ length: n }, () => ({ sides, value: rollDie(sides, rng) }))
}

export function rollD20(mode: DiceMode, rng: Rng = Math.random): { rolls: number[]; result: number } {
  const a = rollDie(20, rng)
  if (mode === 'normal') return { rolls: [a], result: a }
  const b = rollDie(20, rng)
  const result = mode === 'advantage' ? Math.max(a, b) : Math.min(a, b)
  return { rolls: [a, b], result }
}

export function rollWithBonus(
  bonus: number,
  mode: DiceMode = 'normal',
  rng: Rng = Math.random,
  label = 'd20',
): RollResult {
  const d20 = rollD20(mode, rng)
  const total = d20.result + bonus
  const modeNote = mode === 'normal' ? '' : ` ${mode}`
  return {
    expression: `${label}${modeNote}`,
    mode,
    dice: d20.rolls.map((value) => ({ sides: 20, value })),
    modifier: bonus,
    total,
    detail:
      d20.rolls.length === 1
        ? `${d20.result}${formatSigned(bonus)} = ${total}`
        : `${d20.rolls.join(' and ')} → ${d20.result}${formatSigned(bonus)} = ${total}`,
  }
}

export function rollFormula(
  count: number,
  sides: number,
  modifier = 0,
  rng: Rng = Math.random,
): RollResult {
  const dice = rollDice(count, sides, rng)
  const sum = dice.reduce((acc, d) => acc + d.value, 0)
  const total = sum + modifier
  return {
    expression: `${count}d${sides}${modifier ? formatSigned(modifier) : ''}`,
    mode: 'normal',
    dice,
    modifier,
    total,
    detail: `${dice.map((d) => d.value).join(' + ')}${modifier ? formatSigned(modifier) : ''} = ${total}`,
  }
}

export type DeathSaveOutcome =
  | { kind: 'success'; rolls: number[]; result: number }
  | { kind: 'failure'; rolls: number[]; result: number }
  | { kind: 'critical-success'; rolls: number[]; result: number }
  | { kind: 'critical-failure'; rolls: number[]; result: number }

/** 2014 death saving throw: 10+ success, 1 counts as two failures, 20 regain 1 HP. */
export function interpretDeathSave(rolls: number[], result: number): DeathSaveOutcome {
  if (result === 20) return { kind: 'critical-success', rolls, result }
  if (result === 1) return { kind: 'critical-failure', rolls, result }
  if (result >= 10) return { kind: 'success', rolls, result }
  return { kind: 'failure', rolls, result }
}

export function rollDeathSave(rng: Rng = Math.random): DeathSaveOutcome {
  const { rolls, result } = rollD20('normal', rng)
  return interpretDeathSave(rolls, result)
}

function formatSigned(n: number): string {
  return n >= 0 ? `+${n}` : String(n)
}
