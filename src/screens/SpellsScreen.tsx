import { useMemo, useState } from 'react'
import { SpellDetail } from '../components/SpellDetail.tsx'
import { BigButton, Field, Modal, Panel, Pip, TextArea, TextInput } from '../components/ui.tsx'
import {
  SRD_ATTRIBUTION,
  allLibrarySpells,
  emptyLibrarySpell,
  isDomainSpellId,
} from '../data/spellLibrary.ts'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import { preparedSpellLimit } from '../logic/calculations.ts'
import { remainingSlots } from '../logic/resources.ts'
import { isCleric, isLightDomain } from '../logic/identity.ts'
import { cantripCount, cantripLimit, domainSpells, preparedCount } from '../logic/spellbook.ts'
import type { LibrarySpell } from '../types.ts'
import { SPELL_SLOT_LEVELS } from '../types.ts'

type LevelFilter = 'all' | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type FlagFilter = 'all' | 'yes' | 'no'

export function SpellsScreen({ store }: { store: CharacterStore }) {
  const { state } = store
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all')
  const [preparedFilter, setPreparedFilter] = useState<FlagFilter>('all')
  const [concentrationFilter, setConcentrationFilter] = useState<FlagFilter>('all')
  const [ritualFilter, setRitualFilter] = useState<FlagFilter>('all')
  const [castingFilter, setCastingFilter] = useState('all')
  const [open, setOpen] = useState<LibrarySpell | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState(() => emptyLibrarySpell({ id: crypto.randomUUID(), name: '' }))
  const [prepareMessage, setPrepareMessage] = useState<string | null>(null)

  const used = preparedCount(state)
  const limit = preparedSpellLimit(state)
  const cantripsUsed = cantripCount(state)
  const cantripMax = cantripLimit(state)
  const library = allLibrarySpells(state)
  const domain = domainSpells(state)
  const prepared = library
    .filter((spell) => state.preparedSpellIds.includes(spell.id) && !isDomainSpellId(spell.id) && spell.level > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
  const cantripsKnown = library
    .filter((spell) => spell.level === 0 && state.knownCantripIds.includes(spell.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  const castingTimes = useMemo(() => {
    const set = new Set(library.map((s) => s.castingTime).filter(Boolean))
    return ['all', ...[...set].sort()]
  }, [library])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return library
      .filter((spell) => {
        if (isDomainSpellId(spell.id)) return false
        if (levelFilter !== 'all' && spell.level !== levelFilter) return false
        if (q && !`${spell.name} ${spell.description}`.toLowerCase().includes(q)) return false
        if (concentrationFilter === 'yes' && !spell.concentration) return false
        if (concentrationFilter === 'no' && spell.concentration) return false
        if (ritualFilter === 'yes' && !spell.ritual) return false
        if (ritualFilter === 'no' && spell.ritual) return false
        if (castingFilter !== 'all' && spell.castingTime !== castingFilter) return false
        const isPrep = state.preparedSpellIds.includes(spell.id)
        const isCantripKnown = state.knownCantripIds.includes(spell.id)
        if (preparedFilter === 'yes' && !(isPrep || isCantripKnown)) return false
        if (preparedFilter === 'no' && (isPrep || isCantripKnown)) return false
        return true
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
  }, [library, query, levelFilter, concentrationFilter, ritualFilter, castingFilter, preparedFilter, state.preparedSpellIds, state.knownCantripIds])

  const cleric = isCleric(state)
  const lightDomain = isLightDomain(state)

  const grouped = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((level) => ({
    level,
    title: level === 0 ? 'Cantrips' : `Level ${level}`,
    spells: filtered.filter((s) => s.level === level),
  }))

  function quickPrepare(spell: LibrarySpell) {
    if (spell.level === 0) {
      const result = store.toggleCantrip(spell.id)
      setPrepareMessage(result.ok ? null : result.reason)
      return
    }
    const result = store.togglePrepared(spell.id)
    setPrepareMessage(result.ok ? null : result.reason)
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl">Spellbook</h1>
        <p className="text-[var(--muted)]">
          {cleric ? '2014 Cleric list · Wisdom spellcasting' : 'Spells for this character only. The cleric library stays on cleric sheets.'}
        </p>
      </header>

      {cleric ? (
      <Panel>
        <p className="font-[Palatino,Georgia,serif] text-2xl">
          Prepared spells: {used} / {limit}
        </p>
        <p className="text-sm">
          Cantrips: {cantripsUsed} / {cantripMax}.
          {lightDomain ? ' Light Domain spells are always prepared and do not count.' : ''}
        </p>
        {prepareMessage ? <p className="mt-2 rounded-lg border border-[#c44532] p-2 text-sm">{prepareMessage}</p> : null}
      </Panel>
      ) : (
        <Panel>
          <p className="text-sm">
            This sheet is not a cleric. Add a spell below if this character has any. Nothing here is copied from Adrik.
          </p>
          {prepareMessage ? <p className="mt-2 rounded-lg border border-[#c44532] p-2 text-sm">{prepareMessage}</p> : null}
        </Panel>
      )}

      {cleric ? (
      <Panel>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#6a563d]">Spell slots</p>
        <p className="mb-3 text-sm panel-muted">Preparing a spell does not spend a slot. Tap a pip to spend or restore.</p>
        {SPELL_SLOT_LEVELS.filter((level) => state.spellSlots[level].max > 0).map((level) => {
          const row = state.spellSlots[level]
          const remaining = remainingSlots(state.spellSlots, level)
          return (
            <div key={level} className="mb-3">
              <div className="mb-1 flex justify-between text-sm">
                <span>Level {level}</span>
                <span>
                  {remaining} left · {row.used} used · {row.max} max
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: row.max }, (_, i) => {
                  const filled = i < remaining
                  return (
                    <Pip
                      key={i}
                      filled={filled}
                      label={filled ? `Spend a level ${level} slot` : `Restore a level ${level} slot`}
                      onClick={() => {
                        if (filled) store.spendSlot(level)
                        else store.restoreSlot(level)
                      }}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </Panel>
      ) : null}

      {cleric ? (
      <SpellGroup
        title="Prepared spells"
        hint="Pinned until you unprepare them. These use the nine ordinary slots."
        spells={prepared}
        store={store}
        onOpen={setOpen}
        onToggle={quickPrepare}
        empty="None prepared yet. Choose from the library below."
      />
      ) : null}

      {lightDomain ? (
      <SpellGroup
        title="Always prepared · Light Domain"
        hint="These cannot be removed and never use ordinary preparation slots."
        spells={domain}
        store={store}
        onOpen={setOpen}
        domain
        empty="No domain spells unlocked."
      />
      ) : null}

      {cleric ? (
      <SpellGroup
        title="Known cantrips"
        hint="Do not use spell slots or preparation slots. One more cantrip remains unconfirmed."
        spells={cantripsKnown}
        store={store}
        onOpen={setOpen}
        onToggle={quickPrepare}
        empty="No cantrips chosen."
      />
      ) : null}

      {cleric ? (
      <>
      <Panel>
        <h2 className="text-2xl">Filters</h2>
        <TextInput value={query} onChange={setQuery} placeholder="Search spell name" />
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <label>
            Spell level
            <select
              className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc]"
              value={String(levelFilter)}
              onChange={(e) => setLevelFilter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as LevelFilter))}
            >
              <option value="all">All levels</option>
              <option value="0">Cantrips</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  Level {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Prepared
            <select
              className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc]"
              value={preparedFilter}
              onChange={(e) => setPreparedFilter(e.target.value as FlagFilter)}
            >
              <option value="all">Any</option>
              <option value="yes">Prepared / known</option>
              <option value="no">Not prepared</option>
            </select>
          </label>
          <label>
            Concentration
            <select
              className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc]"
              value={concentrationFilter}
              onChange={(e) => setConcentrationFilter(e.target.value as FlagFilter)}
            >
              <option value="all">Any</option>
              <option value="yes">Concentration</option>
              <option value="no">Not concentration</option>
            </select>
          </label>
          <label>
            Ritual
            <select
              className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc]"
              value={ritualFilter}
              onChange={(e) => setRitualFilter(e.target.value as FlagFilter)}
            >
              <option value="all">Any</option>
              <option value="yes">Ritual</option>
              <option value="no">Not ritual</option>
            </select>
          </label>
        </div>
        <label className="mt-2 block text-sm">
          Casting time
          <select
            className="mt-1 min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#f7efdc]"
            value={castingFilter}
            onChange={(e) => setCastingFilter(e.target.value)}
          >
            {castingTimes.map((time) => (
              <option key={time} value={time}>
                {time === 'all' ? 'Any casting time' : time}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      {grouped.map((group) =>
        group.spells.length ? (
          <SpellGroup
            key={group.level}
            title={group.title}
            hint={group.level === 0 ? 'Choose up to the cantrip limit.' : group.level > 3 ? 'Listed for reference and future levels. You can still prepare only spells you can currently use.' : ''}
            spells={group.spells}
            store={store}
            onOpen={setOpen}
            onToggle={quickPrepare}
          />
        ) : null,
      )}

      {filtered.length === 0 ? <p className="text-sm text-[var(--muted)]">No spells match these filters.</p> : null}
      </>
      ) : null}

      <BigButton
        tone="ink"
        onClick={() => {
          setDraft(emptyLibrarySpell({ id: crypto.randomUUID(), name: '' }))
          setAdding(true)
        }}
      >
        Add a spell not in the SRD list
      </BigButton>
      {cleric ? <p className="text-xs text-[var(--muted)]">{SRD_ATTRIBUTION}</p> : null}

      {state.spells.some((s) => s.kind === 'other') ? (
        <Panel>
          <h2 className="text-2xl">Historical notes</h2>
          <p className="text-sm panel-muted">Spells used earlier. Not a current prepared list.</p>
          {state.spells
            .filter((s) => s.kind === 'other')
            .map((s) => (
              <p key={s.id} className="mt-2 text-sm">
                <strong>{s.name}</strong> (level {s.level}). {s.notes}
              </p>
            ))}
        </Panel>
      ) : null}

      {open ? <SpellDetail spell={open} store={store} onClose={() => setOpen(null)} /> : null}

      {adding ? (
        <Modal title="Manual spell" onClose={() => setAdding(false)}>
          <div className="space-y-3">
            <Field label="Name">
              <TextInput value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
            </Field>
            <Field label="Level (0 = cantrip)">
              <TextInput type="number" value={draft.level} onChange={(v) => setDraft({ ...draft, level: Number(v) || 0 })} />
            </Field>
            <Field label="School">
              <TextInput value={draft.school} onChange={(school) => setDraft({ ...draft, school })} />
            </Field>
            <Field label="Casting time">
              <TextInput value={draft.castingTime} onChange={(castingTime) => setDraft({ ...draft, castingTime })} />
            </Field>
            <Field label="Range">
              <TextInput value={draft.range} onChange={(range) => setDraft({ ...draft, range })} />
            </Field>
            <Field label="Duration">
              <TextInput value={draft.duration} onChange={(duration) => setDraft({ ...draft, duration })} />
            </Field>
            <Field label="Description (only what you know)">
              <TextArea value={draft.description} onChange={(description) => setDraft({ ...draft, description })} />
            </Field>
            <Field label="At higher levels">
              <TextArea value={draft.higherLevel} onChange={(higherLevel) => setDraft({ ...draft, higherLevel })} rows={3} />
            </Field>
            <BigButton
              onClick={() => {
                if (!draft.name.trim()) return
                store.addCustomLibrarySpell(draft)
                setAdding(false)
              }}
            >
              Save to library
            </BigButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function SpellGroup({
  title,
  hint,
  spells,
  store,
  onOpen,
  onToggle,
  domain,
  empty,
}: {
  title: string
  hint: string
  spells: LibrarySpell[]
  store: CharacterStore
  onOpen: (spell: LibrarySpell) => void
  onToggle?: (spell: LibrarySpell) => void
  domain?: boolean
  empty?: string
}) {
  const { state } = store
  return (
    <div className="space-y-2">
      <h2 className="text-2xl">{title}</h2>
      {hint ? <p className="text-sm text-[var(--muted)]">{hint}</p> : null}
      {spells.length === 0 && empty ? <p className="text-sm text-[var(--muted)]">{empty}</p> : null}
      {spells.map((spell) => {
        const prepared = state.preparedSpellIds.includes(spell.id)
        const known = state.knownCantripIds.includes(spell.id)
        return (
          <div key={spell.id} className="panel flex items-stretch gap-2 p-0">
            <button type="button" onClick={() => onOpen(spell)} className="min-h-14 flex-1 px-4 py-3 text-left">
              <span className="block font-[Palatino,Georgia,serif] text-lg">{spell.name}</span>
              <span className="text-sm panel-muted">
                {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`}
                {spell.school ? ` · ${spell.school}` : ''}
                {spell.concentration ? ' · C' : ''}
                {spell.ritual ? ' · R' : ''}
                {domain ? ' · Domain' : ''}
              </span>
            </button>
            {domain ? (
              <span className="flex items-center px-3 text-xs uppercase tracking-wide panel-muted">Always</span>
            ) : onToggle ? (
              <button
                type="button"
                onClick={() => onToggle(spell)}
                className={`min-h-14 min-w-24 px-3 text-sm font-semibold ${
                  prepared || known ? 'bg-[#d4b45a] text-[#24190f]' : 'text-[#6a563d]'
                }`}
              >
                {spell.level === 0 ? (known ? 'Known' : 'Choose') : prepared ? 'Prepared' : 'Prepare'}
              </button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
