import { useRef, useState } from 'react'
import { BigButton, Collapsible, Field, Modal, OverrideBadge, Panel, TextArea, TextInput, Unconfirmed } from '../components/ui.tsx'
import type { CharacterStore } from '../hooks/useCharacter.ts'
import {
  abilityModifier,
  attunedCount,
  calculatedSpellAttack,
  calculatedSpellSaveDc,
  effectiveAbilityMod,
  effectiveProficiency,
  formatMod,
  savingThrowBonus,
  skillBonus,
} from '../logic/calculations.ts'
import { previewLevelUp, xpToNextLevel } from '../logic/progression.ts'
import { ABILITIES, ABILITY_LABELS, SKILLS } from '../types.ts'
import { characterFileName } from '../logic/characterLibrary.ts'
import { ADRIK_LOCAL_ID } from '../types.ts'
import type { Ability, CustomResource, Equipment, ExtraWeapon, ResourceRecharge } from '../types.ts'

export function CharacterScreen({ store }: { store: CharacterStore }) {
  const { state } = store
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMessage, setImportMessage] = useState<string | null>(null)
  const [confirmImport, setConfirmImport] = useState<string | null>(null)
  const [levelUp, setLevelUp] = useState(false)
  const [hpGained, setHpGained] = useState(8)
  const [asiNotes, setAsiNotes] = useState('')
  const [levelNotes, setLevelNotes] = useState('')
  const preview = previewLevelUp(state)
  const nextXp = xpToNextLevel(state.identity.level)
  const attuned = attunedCount(state.equipment)

  function downloadBackup() {
    const blob = new Blob([store.exportText()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = characterFileName(store.state)
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4 pb-4">
      <header>
        <h1 className="text-3xl">Character</h1>
        <p className="text-[var(--muted)]">{state.identity.concept}</p>
      </header>

      <Collapsible title="Identity" defaultOpen>
        <Field label="Name">
          <TextInput
            value={state.identity.name}
            onChange={(name) => store.patch((c) => ({ ...c, identity: { ...c.identity, name } }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Race">
            <TextInput
              value={state.identity.race}
              onChange={(race) => store.patch((c) => ({ ...c, identity: { ...c.identity, race } }))}
            />
          </Field>
          <Field label="Class">
            <TextInput
              value={state.identity.className}
              onChange={(className) => store.patch((c) => ({ ...c, identity: { ...c.identity, className } }))}
            />
          </Field>
          <Field label="Subclass">
            <TextInput
              value={state.identity.subclass}
              onChange={(subclass) => store.patch((c) => ({ ...c, identity: { ...c.identity, subclass } }))}
            />
          </Field>
          <Field label="Level">
            <TextInput
              type="number"
              value={state.identity.level}
              onChange={(v) =>
                store.patch((c) => ({ ...c, identity: { ...c.identity, level: Number(v) || 1 } }))
              }
            />
          </Field>
          <Field label="Deity">
            <TextInput
              value={state.identity.deity}
              onChange={(deity) => store.patch((c) => ({ ...c, identity: { ...c.identity, deity } }))}
            />
          </Field>
          <Field label="Campaign">
            <TextInput
              value={state.identity.campaign}
              onChange={(campaign) => store.patch((c) => ({ ...c, identity: { ...c.identity, campaign } }))}
            />
          </Field>
        </div>
        <Field label="Background" hint="Not yet specified">
          <TextInput
            value={state.identity.background}
            onChange={(background) => store.patch((c) => ({ ...c, identity: { ...c.identity, background } }))}
            placeholder="Unconfirmed"
          />
        </Field>
        <Field label="Alignment" hint="Not yet specified">
          <TextInput
            value={state.identity.alignment}
            onChange={(alignment) => store.patch((c) => ({ ...c, identity: { ...c.identity, alignment } }))}
            placeholder="Unconfirmed"
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Age">
            <TextInput
              value={state.identity.age}
              onChange={(age) => store.patch((c) => ({ ...c, identity: { ...c.identity, age } }))}
              placeholder="Unconfirmed"
            />
          </Field>
          <Field label="Height">
            <TextInput
              value={state.identity.height}
              onChange={(height) => store.patch((c) => ({ ...c, identity: { ...c.identity, height } }))}
              placeholder="Unconfirmed"
            />
          </Field>
        </div>
        <Field label="Appearance">
          {state.identity.appearance ? null : <Unconfirmed />}
          <TextArea
            value={state.identity.appearance}
            onChange={(appearance) => store.patch((c) => ({ ...c, identity: { ...c.identity, appearance } }))}
            rows={3}
          />
        </Field>
      </Collapsible>

      <Collapsible title="Ability scores" defaultOpen>
        <div className="grid grid-cols-3 gap-2">
          {ABILITIES.map((ability) => (
            <AbilityEditor key={ability} ability={ability} store={store} />
          ))}
        </div>
        <p className="text-sm panel-muted">
          Proficiency {formatMod(effectiveProficiency(state))}
          {state.overrides.proficiency ? ' (overridden)' : ' (from level)'}. Spell save DC{' '}
          {state.overrides.spellSaveDc ? state.spellSaveDcOverride : calculatedSpellSaveDc(state)}. Spell attack{' '}
          {formatMod(state.overrides.spellAttack && state.spellAttackOverride != null ? state.spellAttackOverride : calculatedSpellAttack(state))}.
        </p>
        <DerivedOverride
          label="Proficiency bonus"
          overridden={state.overrides.proficiency}
          value={state.proficiencyOverride ?? effectiveProficiency(state)}
          calculated={2 + Math.floor((state.identity.level - 1) / 4)}
          onToggle={(on, value) =>
            store.patch((c) => ({
              ...c,
              overrides: { ...c.overrides, proficiency: on },
              proficiencyOverride: on ? value : null,
            }))
          }
        />
        <DerivedOverride
          label="Spell save DC"
          overridden={state.overrides.spellSaveDc}
          value={state.spellSaveDcOverride ?? calculatedSpellSaveDc(state)}
          calculated={calculatedSpellSaveDc(state)}
          onToggle={(on, value) =>
            store.patch((c) => ({
              ...c,
              overrides: { ...c.overrides, spellSaveDc: on },
              spellSaveDcOverride: on ? value : null,
            }))
          }
        />
        <DerivedOverride
          label="Spell attack"
          overridden={state.overrides.spellAttack}
          value={state.spellAttackOverride ?? calculatedSpellAttack(state)}
          calculated={calculatedSpellAttack(state)}
          onToggle={(on, value) =>
            store.patch((c) => ({
              ...c,
              overrides: { ...c.overrides, spellAttack: on },
              spellAttackOverride: on ? value : null,
            }))
          }
        />
        <DerivedOverride
          label="Initiative"
          overridden={state.overrides.initiative}
          value={state.initiativeOverride ?? abilityModifier(state.abilities.dex)}
          calculated={effectiveAbilityMod(state, 'dex')}
          onToggle={(on, value) =>
            store.patch((c) => ({
              ...c,
              overrides: { ...c.overrides, initiative: on },
              initiativeOverride: on ? value : null,
            }))
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Maximum HP">
            <TextInput
              type="number"
              value={state.maxHp}
              onChange={(v) => store.patch((c) => ({ ...c, maxHp: Math.max(1, Number(v) || 1) }))}
            />
          </Field>
          <Field label="Current HP">
            <TextInput
              type="number"
              value={state.currentHp}
              onChange={(v) => store.patch((c) => ({ ...c, currentHp: Math.max(0, Number(v) || 0) }))}
            />
          </Field>
        </div>
      </Collapsible>

      <Collapsible title="Saving throws">
        {ABILITIES.map((ability) => (
          <label key={ability} className="flex min-h-12 items-center justify-between gap-2">
            <span>
              <input
                type="checkbox"
                className="mr-2"
                checked={state.savingThrowProficiency[ability]}
                onChange={(e) =>
                  store.patch((c) => ({
                    ...c,
                    savingThrowProficiency: { ...c.savingThrowProficiency, [ability]: e.target.checked },
                  }))
                }
              />
              {ABILITY_LABELS[ability]}
            </span>
            <strong>{formatMod(savingThrowBonus(state, ability))}</strong>
          </label>
        ))}
      </Collapsible>

      <Collapsible title="Skills" badge="Proficiencies unconfirmed">
        <p className="text-sm panel-muted">No skill proficiencies are confirmed. Tick any that apply.</p>
        {SKILLS.map((skill) => (
          <label key={skill.id} className="flex min-h-12 items-center justify-between gap-2">
            <span>
              <input
                type="checkbox"
                className="mr-2"
                checked={Boolean(state.skillProficiency[skill.id])}
                onChange={(e) =>
                  store.patch((c) => ({
                    ...c,
                    skillProficiency: { ...c.skillProficiency, [skill.id]: e.target.checked },
                  }))
                }
              />
              {skill.name}{' '}
              <span className="text-xs panel-muted">({skill.ability.toUpperCase()})</span>
            </span>
            <strong>{formatMod(skillBonus(state, skill.id))}</strong>
          </label>
        ))}
      </Collapsible>

      <Collapsible title="Progression">
        <p className="text-sm panel-muted">XP and milestones start blank. Nothing is assumed beyond the confirmed level 5.</p>
        <div className="grid grid-cols-2 gap-2">
          <BigButton
            tone={state.progression.mode === 'xp' ? 'gold' : 'ink'}
            onClick={() => store.patch((c) => ({ ...c, progression: { ...c.progression, mode: 'xp' } }))}
          >
            XP
          </BigButton>
          <BigButton
            tone={state.progression.mode === 'milestone' ? 'gold' : 'ink'}
            onClick={() => store.patch((c) => ({ ...c, progression: { ...c.progression, mode: 'milestone' } }))}
          >
            Milestone
          </BigButton>
        </div>
        <Field label="Experience points" hint={nextXp == null ? 'Level 20' : `2014: ${nextXp} XP to reach level ${state.identity.level + 1}`}>
          <TextInput
            type="number"
            value={state.progression.xp}
            onChange={(v) =>
              store.patch((c) => ({ ...c, progression: { ...c.progression, xp: Math.max(0, Number(v) || 0) } }))
            }
          />
        </Field>
        <Field label="Milestone notes">
          <TextArea
            value={state.progression.milestoneNotes}
            onChange={(milestoneNotes) =>
              store.patch((c) => ({ ...c, progression: { ...c.progression, milestoneNotes } }))
            }
            rows={3}
          />
        </Field>
        {preview ? (
          <BigButton onClick={() => setLevelUp(true)}>Level up to {preview.to}</BigButton>
        ) : (
          <p className="text-sm">{state.identity.name} is level 20. No further checklist.</p>
        )}
        {state.progression.history.length ? (
          <div className="space-y-2 text-sm">
            <h3 className="text-lg">Historical levels</h3>
            {state.progression.history.map((record, i) => (
              <p key={`${record.level}-${i}`}>
                Level {record.level}
                {record.date ? ` · ${record.date}` : ''} · +{record.hpGained} HP
                {record.asi ? ` · ${record.asi}` : ''}
                {record.notes ? ` · ${record.notes}` : ''}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-sm panel-muted">No level-up records yet. Level 5 is the starting sheet.</p>
        )}
      </Collapsible>

      <Collapsible title="Currency">
        <p className="text-sm panel-muted">Unconfirmed. Enter coin as you count it.</p>
        <div className="grid grid-cols-5 gap-2">
          {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map((coin) => (
            <Field key={coin} label={coin.toUpperCase()}>
              <TextInput
                type="number"
                value={state.currency[coin]}
                onChange={(v) =>
                  store.patch((c) => ({
                    ...c,
                    currency: { ...c.currency, [coin]: Math.max(0, Number(v) || 0) },
                  }))
                }
              />
            </Field>
          ))}
        </div>
      </Collapsible>

      <Collapsible title="Custom resources">
        <p className="text-sm panel-muted">Limited-use magic items and extra abilities. Short-rest resources also return on a long rest.</p>
        {state.customResources.map((resource) => (
          <ResourceEditor key={resource.id} resource={resource} store={store} />
        ))}
        <BigButton
          tone="ink"
          onClick={() =>
            store.addResource({
              id: crypto.randomUUID(),
              name: 'New resource',
              max: 1,
              used: 0,
              recharge: 'long',
              notes: '',
            })
          }
        >
          Add a resource tracker
        </BigButton>
      </Collapsible>

      <Collapsible title="Equipment" defaultOpen>
        <p className="text-sm">Attuned items: {attuned}/3 (2014 limit).</p>
        <div className="rounded-lg border border-[#c9b17a] bg-[#f7efdc] p-3 text-sm">
          {store.activeCharacterId === ADRIK_LOCAL_ID ? (
            <p>
              <strong>Confirmed AC is 18</strong> and is currently {state.overrides.ac ? 'locked as an override' : 'using the equipment formula'}.
            </p>
          ) : (
            <p>
              Armour Class is currently {state.overrides.ac ? `overridden at ${state.ac}` : `calculated from equipment as ${store.acInfo.total}`}.
            </p>
          )}
          <p className="mt-1">
            Equipped gear calculates as {store.acInfo.total}: {store.acInfo.breakdown.join('; ')}.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {store.activeCharacterId === ADRIK_LOCAL_ID ? (
              <BigButton
                tone="gold"
                onClick={() => store.patch((c) => ({ ...c, overrides: { ...c.overrides, ac: true }, ac: 18 }))}
              >
                Keep AC 18
              </BigButton>
            ) : (
              <BigButton
                tone="gold"
                onClick={() => store.patch((c) => ({ ...c, overrides: { ...c.overrides, ac: true } }))}
              >
                Keep this AC
              </BigButton>
            )}
            <BigButton
              tone="ink"
              onClick={() =>
                store.patch((c) => ({
                  ...c,
                  overrides: { ...c.overrides, ac: false },
                  ac: store.acInfo.total,
                }))
              }
            >
              Use equipment AC ({store.acInfo.total})
            </BigButton>
          </div>
          <Field label="AC value">
            <TextInput
              type="number"
              value={state.ac}
              onChange={(v) =>
                store.patch((c) => ({
                  ...c,
                  ac: Number(v) || 0,
                  overrides: { ...c.overrides, ac: true },
                }))
              }
            />
          </Field>
        </div>
        <DerivedOverride
          label="Speed"
          overridden={state.overrides.speed}
          value={state.speed}
          calculated={store.speedCalc}
          onToggle={(on, value) =>
            store.patch((c) => ({
              ...c,
              overrides: { ...c.overrides, speed: on },
              speed: on ? value : c.speed,
            }))
          }
        />
        {state.equipment.map((item) => (
          <EquipmentEditor key={item.id} item={item} store={store} />
        ))}
        <BigButton
          tone="ink"
          onClick={() =>
            store.addEquipment({
              id: crypto.randomUUID(),
              name: 'New item',
              description: '',
              notes: '',
              equipped: false,
              magicalBonus: 0,
              category: 'other',
              damage: '',
              damageType: '',
              attackBonusNote: '',
              quantity: 1,
              charges: 0,
              maxCharges: 0,
              attunementRequired: false,
              attuned: false,
            })
          }
        >
          Add equipment
        </BigButton>
        <h3 className="pt-2 text-lg">Extra weapons</h3>
        {state.extraWeapons.map((weapon) => (
          <WeaponEditor key={weapon.id} weapon={weapon} store={store} />
        ))}
        <BigButton
          tone="ink"
          onClick={() =>
            store.addWeapon({
              id: crypto.randomUUID(),
              name: 'Weapon',
              attackBonus: '',
              damage: '',
              damageType: '',
              magicalBonus: 0,
              notes: '',
            })
          }
        >
          Add a weapon slot
        </BigButton>
      </Collapsible>

      <Collapsible title="Personality">
        <p className="text-sm italic">“{state.identity.belief}”</p>
        <p className="text-sm font-semibold">{state.identity.motto}</p>
        <Field label="Personality">
          <TextArea
            value={state.identity.personality}
            onChange={(personality) => store.patch((c) => ({ ...c, identity: { ...c.identity, personality } }))}
            rows={6}
          />
        </Field>
        <Field label="Ideals">
          <TextArea
            value={state.identity.ideals}
            onChange={(ideals) => store.patch((c) => ({ ...c, identity: { ...c.identity, ideals } }))}
          />
        </Field>
        <Field label="Bonds">
          <TextArea
            value={state.identity.bonds}
            onChange={(bonds) => store.patch((c) => ({ ...c, identity: { ...c.identity, bonds } }))}
          />
        </Field>
        <Field label="Flaws">
          <TextArea
            value={state.identity.flaws}
            onChange={(flaws) => store.patch((c) => ({ ...c, identity: { ...c.identity, flaws } }))}
          />
        </Field>
      </Collapsible>

      <Collapsible title="Backstory">
        <TextArea
          value={state.identity.backstory}
          onChange={(backstory) => store.patch((c) => ({ ...c, identity: { ...c.identity, backstory } }))}
          rows={8}
        />
      </Collapsible>

      <Collapsible title="Notes">
        <TextArea
          value={state.identity.notes}
          onChange={(notes) => store.patch((c) => ({ ...c, identity: { ...c.identity, notes } }))}
          rows={6}
        />
      </Collapsible>

      {levelUp && preview ? (
        <Modal title={`Level up to ${preview.to}`} onClose={() => setLevelUp(false)}>
          <div className="max-h-[70vh] space-y-3 overflow-y-auto text-sm">
            <p>Nothing is applied until you confirm.</p>
            <ul className="list-disc space-y-1 pl-5">
              {preview.automatedClass === 'manual' ? (
                <li>
                  {state.identity.className || 'This class'} is not fully automated. Hit Dice become {preview.hitDiceMax}d
                  {preview.hitDie}. Spell slots and class resources stay as you have them unless you edit them yourself.
                </li>
              ) : (
                <>
                  <li>Hit Dice become {preview.hitDiceMax}d{preview.hitDie}</li>
                  <li>Prepared cleric spells: {preview.preparedLimit}</li>
                  <li>Cantrips known: {preview.cantrips}</li>
                  <li>Channel Divinity: {preview.channelMax}/rest</li>
                  {preview.flareMax > 0 ? <li>Warding Flare: {preview.flareMax} uses</li> : null}
                  <li>Destroy Undead CR {preview.destroyUndead}</li>
                  <li>
                    Spell slots:{' '}
                    {([1, 2, 3, 4, 5, 6, 7, 8, 9] as const)
                      .filter((level) => preview.spellSlots[level].max > 0)
                      .map((level) => `L${level} ${preview.spellSlots[level].max}`)
                      .join(', ')}
                  </li>
                </>
              )}
              {preview.asi ? <li>Ability Score Improvement at this level</li> : null}
              {preview.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <Field label={`HP gained (formula ${preview.hpFormula}; average ${preview.hpAverage})`}>
              <TextInput type="number" value={hpGained} onChange={(v) => setHpGained(Number(v) || 0)} />
            </Field>
            {preview.asi ? (
              <Field label="Ability score improvement notes">
                <TextArea value={asiNotes} onChange={setAsiNotes} rows={2} />
              </Field>
            ) : null}
            <Field label="Notes">
              <TextArea value={levelNotes} onChange={setLevelNotes} rows={2} />
            </Field>
            <BigButton
              onClick={() => {
                store.confirmLevelUp({
                  hpGained,
                  asiNotes,
                  notes: levelNotes,
                  date: new Date().toISOString().slice(0, 10),
                })
                setLevelUp(false)
              }}
            >
              Confirm level {preview.to}
            </BigButton>
          </div>
        </Modal>
      ) : null}

      <Panel>
        <h2 className="text-2xl">Backup</h2>
        <p className="text-sm">
          Changes save automatically on this phone. Export a JSON file if you change devices or reinstall.
        </p>
        <div className="mt-3 grid gap-2">
          <BigButton onClick={downloadBackup}>Export backup</BigButton>
          <BigButton tone="ink" onClick={() => fileRef.current?.click()}>
            Import backup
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
              setConfirmImport(text)
            }}
          />
          {confirmImport ? (
            <div className="rounded-lg border border-[#c44532] p-3 text-sm">
              <p>
                Replace {state.identity.name}’s current saved data with this backup? Other characters on this device are
                not changed. This cannot be undone except by importing again.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <BigButton
                  tone="danger"
                  onClick={() => {
                    const result = store.importBackup(confirmImport)
                    setConfirmImport(null)
                    setImportMessage(result.ok ? 'Backup restored.' : result.errors.join(' '))
                  }}
                >
                  Replace data
                </BigButton>
                <BigButton tone="ink" onClick={() => setConfirmImport(null)}>
                  Cancel
                </BigButton>
              </div>
            </div>
          ) : null}
          {importMessage ? <p className="text-sm">{importMessage}</p> : null}
        </div>
      </Panel>
    </div>
  )
}

function AbilityEditor({ ability, store }: { ability: Ability; store: CharacterStore }) {
  const { state } = store
  const calculated = abilityModifier(state.abilities[ability])
  const overridden = Boolean(state.overrides.abilityMods[ability])
  const shown = overridden && state.abilityModOverrides[ability] != null ? state.abilityModOverrides[ability] : calculated
  return (
    <div className="rounded-lg border border-[#c9b17a] bg-[#f7efdc] p-2 text-center">
      <p className="text-xs font-semibold uppercase">{ABILITY_LABELS[ability]}</p>
      <TextInput
        type="number"
        value={state.abilities[ability]}
        onChange={(v) =>
          store.patch((c) => ({
            ...c,
            abilities: { ...c.abilities, [ability]: Number(v) || 0 },
          }))
        }
      />
      <p className="mt-1 text-lg font-semibold">{formatMod(shown ?? 0)}</p>
      <OverrideBadge
        overridden={overridden}
        onReset={() =>
          store.patch((c) => ({
            ...c,
            overrides: { ...c.overrides, abilityMods: { ...c.overrides.abilityMods, [ability]: false } },
          }))
        }
      />
      <button
        type="button"
        className="mt-1 min-h-11 text-sm underline"
        onClick={() =>
          store.patch((c) => ({
            ...c,
            overrides: { ...c.overrides, abilityMods: { ...c.overrides.abilityMods, [ability]: true } },
            abilityModOverrides: { ...c.abilityModOverrides, [ability]: shown ?? calculated },
          }))
        }
      >
        Override modifier
      </button>
    </div>
  )
}

function DerivedOverride({
  label,
  overridden,
  value,
  calculated,
  onToggle,
}: {
  label: string
  overridden: boolean
  value: number
  calculated: number
  onToggle: (on: boolean, value: number) => void
}) {
  return (
    <div className="rounded-lg border border-[#c9b17a] p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">{label}</span>
        <OverrideBadge overridden={overridden} onReset={() => onToggle(false, calculated)} />
      </div>
      <p className="text-xs panel-muted">Calculated {formatMod(calculated)}</p>
      <div className="mt-2 flex gap-2">
        <TextInput
          type="number"
          value={value}
          onChange={(v) => onToggle(true, Number(v) || 0)}
        />
      </div>
    </div>
  )
}

function EquipmentEditor({ item, store }: { item: Equipment; store: CharacterStore }) {
  const update = (patch: Partial<Equipment>) => store.updateEquipment({ ...item, ...patch })
  return (
    <details className="rounded-lg border border-[#c9b17a] bg-[#f7efdc]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-3">
        <span>
          {item.name} · ×{item.quantity} {item.equipped ? '· Equipped' : '· Unequipped'}
          {item.attuned ? ' · Attuned' : ''}
        </span>
      </summary>
      <div className="space-y-2 border-t border-[#c9b17a] p-3">
        <Field label="Name">
          <TextInput value={item.name} onChange={(name) => update({ name })} />
        </Field>
        <label className="flex min-h-12 items-center gap-2">
          <input type="checkbox" checked={item.equipped} onChange={(e) => update({ equipped: e.target.checked })} />
          Equipped
        </label>
        <Field label="Category">
          <select
            className="min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#fff8ea]"
            value={item.category}
            onChange={(e) => update({ category: e.target.value as Equipment['category'] })}
          >
            <option value="weapon">Weapon</option>
            <option value="armor">Armor</option>
            <option value="shield">Shield</option>
            <option value="wondrous">Wondrous / magical</option>
            <option value="consumable">Consumable</option>
            <option value="treasure">Treasure</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Quantity">
            <TextInput type="number" value={item.quantity} onChange={(v) => update({ quantity: Math.max(0, Number(v) || 0) })} />
          </Field>
          <Field label="Charges">
            <TextInput type="number" value={item.charges} onChange={(v) => update({ charges: Math.max(0, Number(v) || 0) })} />
          </Field>
          <Field label="Max charges">
            <TextInput type="number" value={item.maxCharges} onChange={(v) => update({ maxCharges: Math.max(0, Number(v) || 0) })} />
          </Field>
        </div>
        <label className="flex min-h-12 items-center gap-2">
          <input
            type="checkbox"
            checked={item.attunementRequired}
            onChange={(e) => update({ attunementRequired: e.target.checked })}
          />
          Requires attunement
        </label>
        <label className="flex min-h-12 items-center gap-2">
          <input type="checkbox" checked={item.attuned} onChange={(e) => update({ attuned: e.target.checked })} />
          Currently attuned
        </label>
        <Field label="Magical bonus">
          <TextInput
            type="number"
            value={item.magicalBonus}
            onChange={(v) => update({ magicalBonus: Number(v) || 0 })}
          />
        </Field>
        <Field label="Damage">
          <TextInput value={item.damage} onChange={(damage) => update({ damage })} />
        </Field>
        <Field label="Damage type">
          <TextInput value={item.damageType} onChange={(damageType) => update({ damageType })} />
        </Field>
        <Field label="Description">
          <TextArea value={item.description} onChange={(description) => update({ description })} />
        </Field>
        <Field label="Notes">
          <TextArea value={item.notes} onChange={(notes) => update({ notes })} rows={2} />
        </Field>
        <BigButton tone="danger" onClick={() => store.removeEquipment(item.id)}>
          Remove
        </BigButton>
      </div>
    </details>
  )
}

function ResourceEditor({ resource, store }: { resource: CustomResource; store: CharacterStore }) {
  const left = resource.max - resource.used
  const update = (patch: Partial<CustomResource>) => store.updateResource({ ...resource, ...patch })
  return (
    <details className="rounded-lg border border-[#c9b17a] bg-[#f7efdc]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-3">
        <span>
          {resource.name} · {left}/{resource.max} · {resource.recharge}
        </span>
      </summary>
      <div className="space-y-2 border-t border-[#c9b17a] p-3">
        <Field label="Name">
          <TextInput value={resource.name} onChange={(name) => update({ name })} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Maximum">
            <TextInput type="number" value={resource.max} onChange={(v) => update({ max: Math.max(0, Number(v) || 0) })} />
          </Field>
          <Field label="Used">
            <TextInput type="number" value={resource.used} onChange={(v) => update({ used: Math.max(0, Number(v) || 0) })} />
          </Field>
        </div>
        <Field label="Recharge">
          <select
            className="min-h-12 w-full rounded-lg border border-[#c9b17a] bg-[#fff8ea]"
            value={resource.recharge}
            onChange={(e) => update({ recharge: e.target.value as ResourceRecharge })}
          >
            <option value="short">Short rest</option>
            <option value="long">Long rest</option>
            <option value="dawn">Dawn</option>
            <option value="manual">Manual only</option>
          </select>
        </Field>
        <Field label="Notes">
          <TextArea value={resource.notes} onChange={(notes) => update({ notes })} rows={2} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <BigButton
            tone="ember"
            disabled={left <= 0}
            onClick={() => update({ used: Math.min(resource.max, resource.used + 1) })}
          >
            Spend
          </BigButton>
          <BigButton tone="ink" disabled={resource.used <= 0} onClick={() => update({ used: Math.max(0, resource.used - 1) })}>
            Restore one
          </BigButton>
        </div>
        <BigButton tone="danger" onClick={() => store.removeResource(resource.id)}>
          Remove tracker
        </BigButton>
      </div>
    </details>
  )
}

function WeaponEditor({ weapon, store }: { weapon: ExtraWeapon; store: CharacterStore }) {
  const update = (patch: Partial<ExtraWeapon>) => store.updateWeapon({ ...weapon, ...patch })
  return (
    <div className="space-y-2 rounded-lg border border-[#c9b17a] p-3">
      <Field label="Name">
        <TextInput value={weapon.name} onChange={(name) => update({ name })} />
      </Field>
      <Field label="Attack bonus">
        <TextInput value={weapon.attackBonus} onChange={(attackBonus) => update({ attackBonus })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Damage">
          <TextInput value={weapon.damage} onChange={(damage) => update({ damage })} />
        </Field>
        <Field label="Type">
          <TextInput value={weapon.damageType} onChange={(damageType) => update({ damageType })} />
        </Field>
      </div>
      <Field label="Magical bonus">
        <TextInput
          type="number"
          value={weapon.magicalBonus}
          onChange={(v) => update({ magicalBonus: Number(v) || 0 })}
        />
      </Field>
      <Field label="Notes">
        <TextArea value={weapon.notes} onChange={(notes) => update({ notes })} rows={2} />
      </Field>
      <BigButton tone="danger" onClick={() => store.removeWeapon(weapon.id)}>
        Remove weapon
      </BigButton>
    </div>
  )
}
