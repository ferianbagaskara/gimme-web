# Gimerra

Gimerra is a private, local-first game library tracker for your backlog, ratings, and game spending. It runs right in your browser and keeps everything in a single `gimerra-data.json` file on your own device.

**Live app:** [https://ferianbagaskara.github.io/gimerra/](https://ferianbagaskara.github.io/gimerra/)

## What You Can Track

- **Overview:** Your playable library count, completion rate, unplayed backlog value, and games needing AI tags — plus **Currently Playing** (with quick status updates), **Up Next — Must Play** (`P1 — Must Play` games with one-click **Start Playing**), and **Replay Later**.
- **Library:** Your full catalog with search, sorting, and filters for Status, Priority (`P1`–`P5`), Rating (`S`–`D`), Experience, Category, Store, and **Unanalyzed** games.
- **Insights:** Total spent, average price (overall and paid average), free games count, **Backlog Health**, **Spend by Status**, **Spend by Store**, and your **Taste Profile** (top experiences and categories from `S — Best` and `A — Great` games), with an **Exclude N/A — Software** toggle.

## How to Use

### 1. Try it first
1. Open [https://ferianbagaskara.github.io/gimerra/](https://ferianbagaskara.github.io/gimerra/).
2. Click **Load example library** to explore with sample games.

### 2. Start with your own library (Desktop Chrome, Edge, or Brave)
1. Click **Create new file** to save a new `gimerra-data.json` on your computer, **Open gimerra-data.json** to load and auto-save directly to an existing file, or **Import JSON copy** to load a separate browser copy without linking the original file.
2. Changes auto-save directly to your linked file while the tab is open, and Gimerra also keeps a local browser working copy in IndexedDB.
3. After a full page reload, Gimerra safely resumes your **Local draft** and last selected tab until you re-open your disk file (**Close / Switch file** → **Open gimerra-data.json**). If you closed a session while keeping its working copy, the Welcome screen lets you **Resume session** or **Download backup JSON**.

### 3. Use on Phone, Tablet, Safari, or Firefox
1. Click **Create new file** or **Open gimerra-data.json** to work locally in browser storage (**Local draft**).
2. Use **Download backup JSON** from the file status menu whenever you want to back up or move your library to another device.

### 4. Fill missing tags with AI Sync (Bring Your Own LLM)
1. Add games with just the basics (**Game Name**, **Backlog Status**, **My Rating**, **Bought Price**, and **Game Store**) and leave **Optional AI Tags** blank.
2. Open **AI Sync (Prompt & Merge)** from the file status menu (or click **Sync JSON** on **Overview**).
3. In **1. Export & Prompt**, click **Copy Prompt + JSON** (or **Copy Prompt Only** and **Download JSON**) and paste it into any AI chat (ChatGPT, Claude, Gemini, etc.).
4. In **2. Import & Review**, paste the AI's JSON response (or click **Upload .json**), click **Analyze JSON**, review the proposed fills, opt in to any tags under **Approve New Vocabulary Tags**, and click **Apply Approved Fills**.

AI Sync only fills blank **Play Priority** (`P1`–`P5`), **Gameplay Experience**, and **Categories**. Any attempted edits to read-only fields, deletions, or invented games are automatically blocked.

### Quick Tips
- **Hide prices:** Click the eye button in the header to mask all prices as `••••••` across views. The **Bought Price** input stays readable while you add or edit a game.
- **File status menu:** Click the status pill in the header (**Saved to disk** / **Local draft**) to check save status, click **Download backup JSON**, open **AI Sync (Prompt & Merge)**, or **Close / Switch file**.
- **Settings (gear button):** Switch between **Light** and **Dark** mode, toggle **English** and **Indonesia**, choose a display currency (`IDR`, `USD`, `JPY`, `EUR`, or `GBP` — updates only the symbol and formatting, keeping stored numbers untouched), and open **Manage Vocabularies** to customize your **Stores**, **Experiences**, and **Categories**.
- **Non-game software:** Setting **Backlog Status** to `N/A — Software` automatically sets **My Rating** and **Play Priority** to `N/A — Software` and clears AI tags so utilities stay separate from your playable backlog.
- **Sync across devices:** Save your `gimerra-data.json` inside your own synced folder, such as Google Drive, OneDrive, iCloud, or Syncthing.

## Privacy & Your Data

Gimerra has no server, no login, and no tracking. Everything runs locally in your browser inside your own `gimerra-data.json` file, and nothing is sent over the internet unless you choose to paste or upload your JSON into an external AI tool during AI Sync.

For technical details on IndexedDB working copies, `gimerra:*` browser storage, schema migration, hardened file saves, conflict handling, production CSP, and recovery backups, see [Storage, Recovery & Reliability](docs/STORAGE_AND_RECOVERY.md).

## Run Locally

If you want to run Gimerra on your own computer:

```bash
npm install
npm run dev
npm run build
```

For full typecheck, lint, unit test, anti-slop, JSON validation, and browser regression commands (`npm run test:browser`), see [Storage, Recovery & Reliability](docs/STORAGE_AND_RECOVERY.md#verification-scripts).
