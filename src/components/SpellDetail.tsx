import { useState } from 'react'
import { isDomainSpellId } from '../data/spellLibrary.ts'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import { preparedSpellLimit } from '../logic/calculations.ts'
import { remainingSlots, wouldReplaceConcentration } from '../logic/resources.ts'
import { cantripCount, cantripLimit, preparedCount } from '../logic/spellbook.ts'
import type { LibrarySpell, SpellSlotLevel } from '../types.ts'
import { SPELL_SLOT_LEVELS } from '../types.ts'
import { BigButton, Field, Modal, TextArea } from './ui.tsx'

export function SpellDetail({
  spell,
  store,
  onClose,
}: {
  spell: LibrarySpell
  store: CharacterStore
  onClose: () => void
}) {
  const { state } = store
  const isCantrip = spell.level === 0
  const isDomain = isDomainSpellId(spell.id) && state.identity.level >= domainMinLevel(spell.id)
  const prepared = state.preparedSpellIds.includes(spell.id)
  const knownCantrip = state.knownCantripIds.includes(spell.id)
  const used = preparedCount(state)
  const limit = preparedSpellLimit(state)
  const cantripsUsed = cantripCount(state)
  const cantripMax = cantripLimit(state)
  const minSlot = Math.max(1, spell.level) as SpellSlotLevel
  const slotChoices = SPELL_SLOT_LEVELS.filter(
    (level) => level >= minSlot && state.spellSlots[level].max > 0,
  )
  const [slot, setSlot] = useState<SpellSlotLevel>(slotChoices[0] ?? 1)
  const [message, setMessage] = useState<string | null>(null)
  const upcastNote = upcastForSlot(spell, slot)
  const notes = state.spellNotes[spell.id] ?? ''

  function onPrepare() {
    if (isCantrip) {
      const result = store.toggleCantrip(spell.id)
      setMessage(result.ok ? null : result.reason)
      return
    }
    if (isDomain) return
    const result = store.togglePrepared(spell.id)
    setMessage(result.ok ? null : result.reason)
  }

  function onCast(replaceConcentration: boolean) {
    const concentrate = spell.concentration
    store.castSpell(
      isCantrip ? null : slot,
      concentrate ? { spellId: spell.id, spellName: spell.name, replace: replaceConcentration } : null,
    )
    onClose()
  }

  const replacing = spell.concentration && wouldReplaceConcentration(state, spell.id)

  return (
    <Modal title={spell.name} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#6a563d]">
          {isCantrip ? 'Cantrip' : `Level ${spell.level}`}
          {spell.school ? ` · ${spell.school}` : ''}
          {isDomain ? ' · Light Domain' : ''}
          {spell.concentration ? ' · Concentration' : ''}
          {spell.ritual ? ' · Ritual' : ''}
        </p>
        <p>
          <strong>Casting time:</strong> {spell.castingTime || 'Not listed in the SRD entry.'}
        </p>
        <p>
          <strong>Range:</strong> {spell.range || 'Not listed.'}
        </p>
        <p>
          <strong>Components:</strong> {spell.components.length ? spell.components.join(', ') : 'Not listed.'}
          {spell.material ? ` (${spell.material})` : ''}
        </p>
        <p>
          <strong>Duration:</strong> {spell.duration || 'Not listed.'}
          {spell.concentration ? ' (concentration)' : ''}
        </p>
        {spell.savingThrow ? (
          <p>
            <strong>Saving throw:</strong> {spell.savingThrow}
            {spell.saveEffect ? ` · ${saveEffectLabel(spell.saveEffect)}` : ''}
          </p>
        ) : null}
        {spell.damageType ? (
          <p>
            <strong>Damage type:</strong> {spell.damageType}
            {spell.attackType ? ` · ${spell.attackType} attack` : ''}
          </p>
        ) : null}
        {spell.area ? (
          <p>
            <strong>Area:</strong> {spell.area}
          </p>
        ) : null}

        <div className="space-y-2 whitespace-pre-wrap leading-relaxed">
          {spell.description ? <p>{spell.description}</p> : <p className="italic panel-muted">No licensed description is stored for this spell. Add notes below rather than guessing the rules.</p>}
        </div>

        <div>
          <h3 className="text-lg">At higher levels</h3>
          {isCantrip && Object.keys(spell.damageAtCharacterLevel).length ? (
            <p>
              This cantrip’s damage increases with character level, not with spell slots:{' '}
              {Object.entries(spell.damageAtCharacterLevel)
                .map(([lvl, dice]) => `level ${lvl}: ${dice}`)
                .join('; ')}
              .
            </p>
          ) : null}
          {spell.higherLevel ? (
            <p className="whitespace-pre-wrap">{spell.higherLevel}</p>
          ) : !isCantrip ? (
            <p>This spell has no additional effect when cast using a higher-level slot.</p>
          ) : (
            <p>Cantrips do not use spell slots.</p>
          )}
          {Object.keys(spell.healAtSlot).length ? (
            <p>
              Healing by slot:{' '}
              {Object.entries(spell.healAtSlot)
                .map(([lvl, expr]) => `level ${lvl}: ${expr}`)
                .join('; ')}
              .
            </p>
          ) : null}
        </div>

        <Field label="Personal notes">
          <TextArea value={notes} onChange={(value) => store.setSpellNote(spell.id, value)} rows={3} />
        </Field>

        {message ? <p className="rounded-lg border border-[#c44532] p-2">{message}</p> : null}

        {isCantrip ? (
          <p>
            Cantrips {cantripsUsed} / {cantripMax}. They do not use preparation slots or spell slots.
          </p>
        ) : isDomain ? (
          <p>Always prepared. Does not count toward {used} / {limit} prepared cleric spells. Casting still uses a spell slot.</p>
        ) : (
          <p>
            Prepared spells: {used} / {limit}
            {!prepared && used >= limit ? '. Limit reached — deselect a prepared spell first.' : '.'}
          </p>
        )}

        <div className="grid gap-2">
          {isCantrip ? (
            <BigButton tone="gold" onClick={onPrepare}>
              {knownCantrip ? 'Unlearn this cantrip' : 'Choose this cantrip'}
            </BigButton>
          ) : isDomain ? null : (
            <BigButton tone="gold" onClick={onPrepare}>
              {prepared ? 'Unprepare' : 'Prepare'}
            </BigButton>
          )}
        </div>

        <h3 className="text-lg">Cast</h3>
        <p className="panel-muted">Opening this panel does not spend a slot.</p>
        {isCantrip ? (
          <BigButton
            tone="ember"
            onClick={() => onCast(true)}
          >
            Cast cantrip{spell.concentration ? ' (concentration)' : ''}
          </BigButton>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {slotChoices.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSlot(level)}
                  className={`min-h-12 rounded-xl border ${
                    slot === level ? 'bg-[#d4b45a]' : 'border-[#c9b17a] bg-[#f7efdc]'
                  }`}
                >
                  Level {level}
                  <span className="block text-xs">{remainingSlots(state.spellSlots, level)} left</span>
                </button>
              ))}
            </div>
            {upcastNote ? <p>{upcastNote}</p> : null}
            {replacing ? (
              <p className="rounded-lg border border-[#c44532] p-2">
                You are concentrating on {state.concentration.spellName}. Casting this will not drop it unless you
                choose to replace concentration.
              </p>
            ) : null}
            <BigButton
              tone="ember"
              disabled={remainingSlots(state.spellSlots, slot) <= 0}
              onClick={() => onCast(true)}
            >
              {replacing ? 'Cast, spend slot, replace concentration' : 'Cast and spend slot'}
            </BigButton>
            {replacing ? (
              <BigButton
                tone="ink"
                disabled={remainingSlots(state.spellSlots, slot) <= 0}
                onClick={() => onCast(false)}
              >
                Cast and keep current concentration
              </BigButton>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  )
}

function domainMinLevel(id: string): number {
  if (id === 'guardian-of-faith' || id === 'wall-of-fire') return 7
  if (id === 'flame-strike' || id === 'scrying') return 9
  if (id === 'flaming-sphere' || id === 'scorching-ray') return 3
  if (id === 'daylight' || id === 'fireball') return 5
  return 1
}

function saveEffectLabel(value: string): string {
  if (value === 'half') return 'half damage on a success'
  if (value === 'none') return 'no effect on a success'
  return value
}

function upcastForSlot(spell: LibrarySpell, slot: number): string | null {
  if (spell.level === 0 || slot <= spell.level) {
    if (spell.healAtSlot[String(slot)]) return `Healing at this slot: ${spell.healAtSlot[String(slot)]}.`
    if (spell.damageAtSlot[String(slot)]) return `Damage at this slot: ${spell.damageAtSlot[String(slot)]}${spell.damageType ? ` ${spell.damageType}` : ''}.`
    return null
  }
  const parts: string[] = []
  if (spell.higherLevel) parts.push(spell.higherLevel)
  if (spell.healAtSlot[String(slot)]) parts.push(`Healing at this slot: ${spell.healAtSlot[String(slot)]}.`)
  if (spell.damageAtSlot[String(slot)]) {
    parts.push(`Damage at this slot: ${spell.damageAtSlot[String(slot)]}${spell.damageType ? ` ${spell.damageType}` : ''}.`)
  }
  return parts.length ? parts.join(' ') : 'No extra effect is listed for this higher slot in the SRD entry.'
}
