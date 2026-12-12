# MFF Tier Atlas

A plain **scatter plot of every character** in Cynicalex’s Marvel Future Fight community tier list. It has two labeled axes and small type-colored circles on one white chart. Hover for name, reference portrait, tier and exact source rank; click or tap for details.

The app displays the community’s existing rankings. It does not calculate character strength or require personal ratings to fill the map.

## Run the application

Python **3.10 or newer** is supported. This computer’s `python` command uses **Python 3.13.13**.

1. Open PowerShell.
2. Run:

   ```powershell
   cd E:\Coding-practice\Projects\mff-tier-list
   python run.py
   ```

3. Open **http://127.0.0.1:8000** in your browser.
4. Keep the terminal open. Press **Ctrl+C** to stop the application.

No dependency installation or build step is needed. Use `python --version` to verify the interpreter. This computer’s separate `py` launcher defaults to an older interpreter, so use `python` here. On macOS/Linux, use `python3 run.py`. From the project root, `python -m backend` and `npm start` are alternative launch commands.

If port 8000 is occupied, use `python run.py --port 8001`, then open **http://127.0.0.1:8001**. Opening `frontend/index.html` directly does not work; the page needs the Python data endpoint. Paths are resolved from the project files, so launching `run.py` by its absolute path also works from another directory.

After a code update, restart the server and refresh the browser. Use **Ctrl+Shift+R** if an old page remains visible.

## Read the rankings correctly

The source is strongest in the **center**:

- **Beyond Meta** characters are strong in both PvE and PvP. The central column also contains the separately labeled **Support Beyond Meta** group.
- Going **left** from the center: High Meta PvE → Low Meta → Useful → Useable.
- Going **right** from the center: High Meta PvP → Low Meta → Useful → Useable.
- Within **every column**, top to bottom is strongest to weakest.
- **Tier takes priority over row.** Every character in a stronger tier outranks every character in the next weaker tier.

For example, in the source used for this build:

**Galactus → … → Stryfe → Wasp → …**

Galactus is first in High Meta PvP. Stryfe is last in that tier, but still outranks Wasp, who is first in Low Meta PvP. The same tier-then-row rule applies to PvE. Character type does not override this ranking.

## How those ranks appear on the map

| Source ordering | Map position |
| --- | --- |
| Stronger PvE tier | Farther right |
| Earlier source row within a PvE tier | Farther right within that tier’s range |
| Stronger PvP tier | Higher |
| Earlier source row within a PvP tier | Higher within that tier’s range |
| Central column | Upper right, ranked by source row in both directions |
| Meme Tier | Lower-left part of the same plot; earlier rows are farther right |

Every character has a distinct ranking coordinate on its relevant axis. Tier labels are axis ticks, with no boxes, grids of characters, separate strips, connecting paths or prose inside the plot. A lower-tier character can never overtake a higher-tier character through layout. Stable spread on the other axis keeps specialist circles apart; that spread is for readability, not an extra opposite-mode rating. Axis spacing expresses source order, not measured differences in power.

For a specialist, its ranked position is `s = tier_start + tier_width × (1 − row_rank / (tier_count + 1))`. The four specialist tiers use starts 0.14, 0.31, 0.48 and 0.65, each with width 0.17. The initial visual spread is `v = s × (0.12 + 0.60 × h)`, where `h` is a stable number from the character ID between 0 and 1. A PvE specialist uses `s` horizontally and `v` vertically; a PvP specialist uses `s` vertically and `v` horizontally. Only the coordinate containing `s` is a source ranking. The other coordinate cannot be used to infer that specialist's opposite-mode quality.

If circles touch, the code tries offsets of 0, +9, −9, +18, −18 pixels, and so on, only on the visual-spacing axis. The ranked coordinate is never moved. Central characters use their source order on both axes, with no cosmetic spread. An invariant test changes every character's spread seed and checks that all ranks and ranked-axis coordinates remain identical.

Hover details show the character’s **rank within their tier/group** and, for PvE/PvP specialists, their sequential order across that mode’s four source columns. Central fighters and top supports retain their separate group labels and within-group ranks, plus their shared center-column position. Selecting a character shows the neighbors immediately above and below in that source ordering, including tier boundaries.

All characters—including all central supports and all Meme Tier characters—are drawn by default. There are no preview limits or hidden “more” groups. Filtering preserves the original positions and rank numbers.

## Controls

Text throughout the page, chart axes, hover cards and dialogs uses larger sizes. The chart keeps a readable minimum width and scrolls within its panel on smaller screens. A highlighted **Important context** notice above the filters explains that spread on a specialist's other axis is not an additional rating; this notice stays inside the fullscreen view too.

- **Hover or keyboard focus:** Name, portrait if available, character type, tier and rank.
- **Click, Enter, Space, or tap:** Details, traits, neighbors and original source cell.
- **Search:** Find a name. Press `/` to focus the search field.
- **Types:** Combat (red), Blast (blue), Speed (green), Universal (purple). Tooltip and accessible names also state the type.
- **Trait buttons:** 🤝 Support, 🧩 Needs artifact, 👑 Good leadership, 📆 Seasonal uniform, and 😈 Very easy to play (PvE), read directly from the sheet's markers. Select several to show characters matching **every** selected trait. Click a selected button to remove it; **All traits** clears only trait filters. These combine with search, type and mode filters while preserving original ranks and positions.
- **Mode filter:** Whole roster, PvE plus central characters, PvP plus central characters, or central characters only.
- **Zoom:** Enlarge the chart; scroll within its panel on smaller screens.
- **Fullscreen:** Expand the chart and its filters to the screen. Hover details, character dialogs and zoom still work. Use **Exit fullscreen** or **Esc** to return; selections and ranks are preserved. Browsers that cannot enter native fullscreen expand the chart to the browser window instead.
- **Reset view:** Clear filters and restore the normal zoom.

The page is read-only. The superseded personal-rating UI is gone; any old browser-local rating data is left untouched and is not used by this map.

## Google Sheets connection

[Cynicalex Mega Guides — TIER LIST](https://docs.google.com/spreadsheets/d/1H0Hcl9oVZV9gA266xkJAqPv5bD1qwqhC5NeVbLj_-FE/edit#gid=1415561516)

The Python server reads the public workbook’s Excel export. **TIER LIST** owns character names, source cells, row order, tiers, traits and type colors. **CHARINDEX** and **CHAMP BUILDING** only supply optional portrait URLs. Their older rankings never replace the main sheet. Formulas and instructions embedded in the workbook are not executed.

The Excel export preserves the cell fills used for character type; CSV would lose them. The whole workbook is about 12 MB, so the server shares one cache across visitors.

1. The page checks its local endpoint on opening, every minute while visible, and when you return to the tab.
2. The server downloads Google’s export at most once every **five minutes** during normal requests.
3. **Refresh** requests a new download, with a **30-second cooldown**.
4. Successful reads update ignored `.cache/sheet.json`. “Last synced” is the last successful fetch time.
5. A failed fetch, private sheet, or unexpected source layout keeps the last good data and shows a notice.
6. On a fresh checkout, `data/snapshot.json` provides a real fallback. Its original fetch timestamp is preserved when only the local interpretation changes.

Google’s own export caching can delay source edits. The source must remain publicly readable with export access. Portraits may show an older uniform; missing or failed images use initials.

To deliberately update the bundled fallback from the live guide:

```powershell
python run.py --snapshot
```

Ordinary refreshes only update the runtime cache. No operation writes to the shared Google Sheet.

## Portrait and icon sources

Character portraits come from image URLs already present in the guide. The parser first checks **CHARINDEX column K** using the names in B/C/E. It then uses **CHAMP BUILDING column AD** as a fallback, matching the name in column C. Matching uses normalized character names. No external character API is used.

The stored portrait URLs currently point to Cloudinary’s **`mff-master-guides`** collection on **`res.cloudinary.com`**. For example, Psylocke’s reference is:

```text
https://res.cloudinary.com/mff-master-guides/image/upload/c_scale,w_100/v1/mff/psylocke_uni3.png
```

The backend returns the URL in each character’s `portrait` field. The browser loads the image directly when showing the tooltip or detail dialog. The app does not download a local portrait collection or proxy the images. Missing URLs and failed image loads use initials; some references may depict older uniforms.

The graph dots are native SVG circles and the type markers are CSS shapes. They do not come from an icon service. The only local icon is the site favicon at `frontend/public/favicon.svg`.

## Project structure

```text
mff-tier-list/
├── frontend/
│   ├── index.html
│   ├── src/
│   │   ├── app.js             # Rendering, interactions and API refresh
│   │   └── model.js           # Source ranks, plot coordinates and filters
│   ├── styles/
│   │   └── main.css
│   └── public/
│       └── favicon.svg
├── backend/
│   ├── __init__.py
│   ├── __main__.py            # CLI: port, host and snapshot options
│   ├── config.py              # Project paths and source connection
│   ├── http_server.py         # Frontend assets and read-only API routes
│   └── services/
│       ├── __init__.py
│       ├── workbook.py        # Parse values, rank order, types and portraits
│       ├── google_sheets.py   # Download the public workbook
│       └── cache.py           # Refresh timing and last-good fallback
├── data/
│   └── snapshot.json
├── tests/
│   ├── frontend/
│   │   └── model.test.js
│   └── backend/
│       ├── fixtures.py
│       ├── test_workbook.py
│       ├── test_cache.py
│       └── test_http.py
├── run.py                     # Start the application
├── package.json               # Optional npm start and test commands
├── README.md
├── AGENTS.md
└── .gitignore
```

The frontend requests `/api/tier-list`. Python serves the page and its assets from `frontend/`; backend source, tests and raw data files are not publicly served. `frontend/public/` holds local static assets, with the favicon served as `/favicon.svg`. The data snapshot stays separate from application code; runtime cache goes into ignored `.cache/`.

## Checks

Run the Python tests and, with Node.js 18+ installed, the JavaScript tests:

```powershell
python -m unittest discover -s tests/backend -v
npm test
```

Regression checks cover every source character appearing once, strictly ordered coordinates for every row, whole-tier precedence, the Galactus/Stryfe/Wasp boundary, central both-mode placement, no overlapping circles, stable filters and row swaps. Browser checks cover tooltips, portraits/fallbacks, keyboard and touch details, zoom, desktop/mobile layout, refresh and failure notices. Shared-sheet edits are simulated with fixtures; tests do not change the community guide.

The frontend uses native JavaScript modules, SVG, system fonts and native dialogs. Portraits have initials as a fallback. No runtime packages or analytics are included.

## GitHub and hosting

`.gitignore` excludes `.github/` (as requested), local tool/editor files, runtime cache, Python environments and bytecode, dependency folders, build/test output and local environment files. Application source, tests, lockfiles, README.md, AGENTS.md and the bundled `data/snapshot.json` are intentionally included. Environment templates such as `.env.example` remain trackable.

Ignore rules prevent new files from being added; they do not remove files that were already committed. If a newly ignored path is still tracked, use `git rm --cached` for that specific path, then commit the removal. This keeps the local files. A normal removal commit does not erase earlier Git history.

This version needs a Python process, so GitHub Pages alone cannot run it. A later deployment can run `python run.py --host 0.0.0.0 --port <port>` on a Python-capable host behind its HTTPS service. The bundled HTTP server is suitable for local development and small demos. No public deployment is configured by this project.

Unofficial fan project. Rankings are attributed to Cynicalex; Marvel characters and game artwork belong to their respective owners.
