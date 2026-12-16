# Adrik Table

Frozen Dungeons & Dragons 5e (2014) companion for real game nights. Built first for **Adrik Frostbeard**, a level 5 Hill Dwarf Light Domain Cleric, and now holds other characters on the same phone.

This is the table edition: [github.com/M-Sheard/Adrik-table](https://github.com/M-Sheard/Adrik-table). It stays local — no accounts, no cloud, no shared campaigns. Continuing platform work lives in [Adrik-companion](https://github.com/M-Sheard/Adrik-companion), not here.

## What you can do

- Tap **Switch** to open, create, duplicate, archive, or export characters. Adrik Frostbeard is the first character and is never overwritten by another sheet.
- Open **Combat** first: hit points, AC, Lightbringer, ability checks, spell slots, class resources, and prepared-spell shortcuts.
- Browse the 2014 SRD Cleric spell list on **Spells**. Prepare up to nine spells. Light Domain spells stay always prepared for Adrik.
- Track **Warding Flare**, **Channel Divinity**, hit dice, short rest, and long rest.
- Keep an adventure journal, coin, item charges, attunement, and custom resources.
- Confirm a level-up checklist before anything changes.
- Export and import a JSON backup.

Adrik’s confirmed Armour Class is **18**. Medium armour plus Dexterity −1 currently adds up to **16**. The app keeps 18 until you decide what the missing bonus is.

## Run it on a computer

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
npm run dev
```

Then open the address shown in the terminal (this project uses `http://127.0.0.1:4322`).

```bash
npm test      # calculation and rest tests
npm run build # production files in dist/
```

## Put it on your Android phone

1. Publish or host the built site over **https**.
2. Open it in **Chrome**.
3. Menu → **Install app** or **Add to Home screen**.
4. Open Adrik Table from the home screen.

After it has loaded once, it should still open with no signal. Character data lives on that phone.

## Backup and restore

On the **Character** tab:

- **Export backup** downloads a JSON file. Keep a copy after each session.
- **Import backup** replaces data on this device after you confirm.

Reinstalling the app, clearing site data, or switching phones will lose the local sheet unless you import a backup.

## Rules

Calculations follow **2014** D&D 5e. Spell text that was not supplied is left blank. Nothing is fetched from the internet.

## Do not add here

- User accounts
- A cloud database
- Shared campaigns
- Features that would change Adrik’s confirmed sheet without an explicit request
