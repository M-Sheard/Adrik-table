import { BigButton, Collapsible, Field, Panel, TextArea, TextInput } from '../components/ui.tsx'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import type { JournalSession } from '../types.ts'

function emptySession(number: number): JournalSession {
  return {
    id: crypto.randomUUID(),
    number,
    date: new Date().toISOString().slice(0, 10),
    summary: '',
    npcs: '',
    locations: '',
    quests: '',
    discoveries: '',
    loot: '',
    mysteries: '',
    developments: '',
  }
}

export function JournalScreen({ store }: { store: CharacterStore }) {
  const { state } = store
  const sessions = [...state.journal.sessions].sort((a, b) => b.number - a.number)

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl">Adventure Journal</h1>
        <p className="text-[var(--muted)]">{state.identity.campaign}</p>
      </header>

      <Panel>
        <h2 className="text-2xl">Story so far</h2>
        <p className="mb-2 text-sm panel-muted">Write this by hand. Nothing here is invented.</p>
        <TextArea
          value={state.journal.storySoFar}
          onChange={(storySoFar) =>
            store.patch((current) => ({ ...current, journal: { ...current.journal, storySoFar } }))
          }
          rows={6}
        />
      </Panel>

      <BigButton
        onClick={() => {
          const nextNumber =
            state.journal.sessions.reduce((max, session) => Math.max(max, session.number), 0) + 1
          store.addSession(emptySession(nextNumber))
        }}
      >
        Add a session
      </BigButton>

      {sessions.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No sessions recorded yet.</p>
      ) : null}

      {sessions.map((session) => (
        <SessionCard key={session.id} session={session} store={store} />
      ))}
    </div>
  )
}

function SessionCard({ session, store }: { session: JournalSession; store: CharacterStore }) {
  const update = (patch: Partial<JournalSession>) => store.updateSession({ ...session, ...patch })
  return (
    <Collapsible title={`Session ${session.number}`} badge={session.date || 'No date'}>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Session number">
          <TextInput
            type="number"
            value={session.number}
            onChange={(v) => update({ number: Math.max(1, Number(v) || 1) })}
          />
        </Field>
        <Field label="Date">
          <TextInput value={session.date} onChange={(date) => update({ date })} />
        </Field>
      </div>
      <Field label="Summary">
        <TextArea value={session.summary} onChange={(summary) => update({ summary })} />
      </Field>
      <Field label="NPCs encountered">
        <TextArea value={session.npcs} onChange={(npcs) => update({ npcs })} rows={3} />
      </Field>
      <Field label="Locations visited">
        <TextArea value={session.locations} onChange={(locations) => update({ locations })} rows={3} />
      </Field>
      <Field label="Quests and objectives">
        <TextArea value={session.quests} onChange={(quests) => update({ quests })} rows={3} />
      </Field>
      <Field label="Discoveries">
        <TextArea value={session.discoveries} onChange={(discoveries) => update({ discoveries })} rows={3} />
      </Field>
      <Field label="Loot">
        <TextArea value={session.loot} onChange={(loot) => update({ loot })} rows={3} />
      </Field>
      <Field label="Unresolved mysteries">
        <TextArea value={session.mysteries} onChange={(mysteries) => update({ mysteries })} rows={3} />
      </Field>
      <Field label="Character developments">
        <TextArea value={session.developments} onChange={(developments) => update({ developments })} rows={3} />
      </Field>
      <BigButton tone="danger" onClick={() => store.removeSession(session.id)}>
        Remove session
      </BigButton>
    </Collapsible>
  )
}
