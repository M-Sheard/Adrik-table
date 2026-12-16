import { useRef, useState } from 'react'
import { BigButton, Field, Modal, Panel, TextInput } from '../components/ui.tsx'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import { characterFileName } from '../logic/characterLibrary.ts'
import type { LibraryBackupSummary } from '../logic/backup.ts'
import type { CharacterRecord } from '../types.ts'

function portraitLetter(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed[0]!.toUpperCase() : '?'
}

function summary(record: CharacterRecord): string {
  const { race, className, subclass, level } = record.state.identity
  const bits = [
    race,
    className ? `Level ${level} ${className}` : `Level ${level}`,
    subclass,
  ].filter((part) => part && String(part).trim())
  return bits.join(' · ') || 'No class details yet'
}

function download(record: CharacterRecord, text: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = characterFileName(record.state)
  a.click()
  URL.revokeObjectURL(url)
}

export function CharactersScreen({
  store,
  onOpen,
}: {
  store: CharacterStore
  onOpen: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [race, setRace] = useState('')
  const [className, setClassName] = useState('')
  const [subclass, setSubclass] = useState('')
  const [level, setLevel] = useState('1')
  const [message, setMessage] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const libraryFileRef = useRef<HTMLInputElement>(null)
  const [libraryPreview, setLibraryPreview] = useState<{
    text: string
    summary: LibraryBackupSummary
  } | null>(null)
  const active = store.library.characters.filter((record) => !record.archived)
  const archived = store.library.characters.filter((record) => record.archived)

  function fail(reason: string) {
    setMessage(reason)
  }

  function open(id: string) {
    const result = store.openCharacter(id)
    if (result && !result.ok) {
      fail(result.reason)
      return
    }
    onOpen()
  }

  return (
    <div className="space-y-4 pb-16">
      <header>
        <h1 className="text-3xl">Characters</h1>
        <p className="text-[var(--muted)]">
          Each character has its own sheet. Changing one never overwrites another.
        </p>
      </header>

      {message ? (
        <p className="rounded-xl border border-[#c44532] bg-[#2a1614] p-3 text-sm">{message}</p>
      ) : null}

      <div className="space-y-3">
        {active.map((record) => (
          <CharacterCard
            key={record.id}
            record={record}
            selected={record.id === store.activeCharacterId}
            pendingDelete={pendingDelete === record.id}
            onOpen={() => open(record.id)}
            onDuplicate={() => {
              const result = store.copyCharacter(record.id)
              if (result && !result.ok) fail(result.reason)
              else onOpen()
            }}
            onArchive={() => {
              const result = store.archiveCharacter(record.id)
              if (result && !result.ok) fail(result.reason)
            }}
            onExport={() => download(record, store.exportCharacterText(record))}
            onAskDelete={() => setPendingDelete(record.id)}
            onCancelDelete={() => setPendingDelete(null)}
            onConfirmDelete={() => {
              const result = store.deleteCharacter(record.id)
              setPendingDelete(null)
              if (result && !result.ok) fail(result.reason)
            }}
          />
        ))}
      </div>

      <Panel>
        <h2 className="text-2xl">New character</h2>
        <p className="text-sm panel-muted">
          Starts as a blank 2014 sheet. It does not copy Adrik’s spells, gear, or story. A guided creator comes later.
        </p>
        <div className="mt-3 grid gap-2">
          <Field label="Name">
            <TextInput value={name} onChange={setName} placeholder="Character name" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Race">
              <TextInput value={race} onChange={setRace} />
            </Field>
            <Field label="Class">
              <TextInput value={className} onChange={setClassName} />
            </Field>
            <Field label="Subclass">
              <TextInput value={subclass} onChange={setSubclass} />
            </Field>
            <Field label="Level">
              <TextInput type="number" value={level} onChange={setLevel} />
            </Field>
          </div>
          <BigButton
            onClick={() => {
              if (!name.trim()) {
                fail('Give the character a name.')
                return
              }
              const result = store.makeCharacter({
                name,
                race,
                className,
                subclass,
                level: Number(level) || 1,
              })
              if (result && !result.ok) fail(result.reason)
              else {
                setName('')
                setRace('')
                setClassName('')
                setSubclass('')
                setLevel('1')
                onOpen()
              }
            }}
          >
            Create character
          </BigButton>
        </div>
      </Panel>

      <Panel>
        <h2 className="text-2xl">Full library backup</h2>
        <p className="text-sm panel-muted">
          Export every character, including archived sheets. Restore replaces this device’s library after you confirm.
          Merge keeps existing sheets and adds the backup’s characters (duplicate ids get new ids).
        </p>
        <div className="mt-3 grid gap-2">
          <BigButton
            onClick={() => {
              const blob = new Blob([store.exportLibraryText()], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = 'adrik-table-library.json'
              a.click()
              URL.revokeObjectURL(url)
            }}
          >
            Export all characters
          </BigButton>
          <BigButton tone="ink" onClick={() => libraryFileRef.current?.click()}>
            Restore or merge a library
          </BigButton>
          <input
            ref={libraryFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const text = await file.text()
              const inspected = store.inspectLibraryFile(text)
              if (inspected.kind !== 'library') {
                fail(inspected.kind === 'invalid' ? inspected.errors.join(' ') : 'That file is not a full library backup.')
                return
              }
              setLibraryPreview({ text, summary: inspected.summary })
            }}
          />
        </div>
      </Panel>

      {libraryPreview ? (
        <Modal title="Library backup" onClose={() => setLibraryPreview(null)}>
          <p className="text-sm">
            {libraryPreview.summary.characterCount} characters
            {libraryPreview.summary.archivedCount
              ? ` (${libraryPreview.summary.archivedCount} archived)`
              : ''}
            . Active: {libraryPreview.summary.activeName}.
          </p>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {libraryPreview.summary.names.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm">Nothing is changed until you choose Restore or Merge.</p>
          <div className="mt-3 grid gap-2">
            <BigButton
              tone="danger"
              onClick={() => {
                const result = store.restoreLibraryBackup(libraryPreview.text)
                setLibraryPreview(null)
                if (!result.ok) fail(result.errors.join(' '))
                else onOpen()
              }}
            >
              Restore (replace this device)
            </BigButton>
            <BigButton
              onClick={() => {
                const result = store.mergeLibraryBackup(libraryPreview.text)
                setLibraryPreview(null)
                if (!result.ok) fail(result.errors.join(' '))
              }}
            >
              Merge (keep current characters)
            </BigButton>
            <BigButton tone="ink" onClick={() => setLibraryPreview(null)}>
              Cancel
            </BigButton>
          </div>
        </Modal>
      ) : null}

      <Panel>
        <h2 className="text-2xl">Import as a new character</h2>
        <p className="text-sm panel-muted">
          Adds a sheet from a JSON backup. Existing characters on this device are left alone.
        </p>
        <div className="mt-3">
          <BigButton tone="ink" onClick={() => fileRef.current?.click()}>
            Import JSON
          </BigButton>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const text = await file.text()
              const result = store.importAsNewCharacter(text)
              if (!result.ok) fail(result.errors.join(' '))
              else onOpen()
            }}
          />
        </div>
      </Panel>

      {archived.length ? (
        <section className="space-y-3">
          <h2 className="text-xl text-[var(--gold)]">Archived</h2>
          <p className="text-sm text-[var(--muted)]">Restore an archived character before using it in play.</p>
          {archived.map((record) => (
            <Panel key={record.id}>
              <div className="flex gap-3">
                <Portrait name={record.state.identity.name} />
                <div className="min-w-0 flex-1">
                  <p className="font-[Palatino,Georgia,serif] text-xl">{record.state.identity.name}</p>
                  <p className="text-sm panel-muted">{summary(record)}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <BigButton
                  onClick={() => {
                    const result = store.restoreCharacter(record.id)
                    if (result && !result.ok) fail(result.reason)
                  }}
                >
                  Restore
                </BigButton>
                <BigButton
                  tone="danger"
                  onClick={() => {
                    const result = store.deleteCharacter(record.id)
                    if (result && !result.ok) fail(result.reason)
                  }}
                >
                  Delete
                </BigButton>
              </div>
            </Panel>
          ))}
        </section>
      ) : null}
    </div>
  )
}

function Portrait({ name }: { name: string }) {
  return (
    <div
      aria-hidden
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#2a231c] font-[Palatino,Georgia,serif] text-2xl text-[#d4b45a]"
    >
      {portraitLetter(name)}
    </div>
  )
}

function CharacterCard({
  record,
  selected,
  pendingDelete,
  onOpen,
  onDuplicate,
  onArchive,
  onExport,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  record: CharacterRecord
  selected: boolean
  pendingDelete: boolean
  onOpen: () => void
  onDuplicate: () => void
  onArchive: () => void
  onExport: () => void
  onAskDelete: () => void
  onCancelDelete: () => void
  onConfirmDelete: () => void
}) {
  const campaign = record.state.identity.campaign.trim()
  return (
    <Panel className={selected ? 'ring-2 ring-[#8a3b12]' : ''}>
      <div className="flex gap-3">
        <Portrait name={record.state.identity.name} />
        <div className="min-w-0 flex-1">
          <p className="font-[Palatino,Georgia,serif] text-xl">{record.state.identity.name}</p>
          <p className="text-sm">{summary(record)}</p>
          {campaign ? <p className="text-sm panel-muted">{campaign}</p> : null}
          {selected ? <p className="mt-1 text-xs font-semibold uppercase tracking-wide">Open now</p> : null}
        </div>
      </div>
      {pendingDelete ? (
        <div className="mt-3 rounded-lg border border-[#c44532] p-3 text-sm">
          <p>Delete {record.state.identity.name}? This cannot be undone from this screen.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <BigButton tone="danger" onClick={onConfirmDelete}>
              Delete
            </BigButton>
            <BigButton tone="ink" onClick={onCancelDelete}>
              Cancel
            </BigButton>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton onClick={onOpen}>{selected ? 'Back to sheet' : 'Open'}</BigButton>
          <BigButton tone="ink" onClick={onDuplicate}>
            Duplicate
          </BigButton>
          <BigButton tone="ink" onClick={onArchive}>
            Archive
          </BigButton>
          <BigButton tone="ink" onClick={onExport}>
            Export
          </BigButton>
          <BigButton tone="danger" className="col-span-2" onClick={onAskDelete}>
            Delete
          </BigButton>
        </div>
      )}
    </Panel>
  )
}
