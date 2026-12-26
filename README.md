# Northlead CRM

A private lead tracker that runs entirely in your browser. Upload your Excel tracker, assign leads, follow up, and write the result back to the same sheet. There is no server and no sample data: it is empty until you upload a file.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

## Build it

```bash
npm run build
```

The finished site is in `dist`. To try it exactly as it will be served, with the security headers on:

```bash
npm run preview
```

## Put it on Netlify

**Drag and drop:** run the build, open <https://app.netlify.com/drop>, and drop the `dist` folder on the page.

**From Git:** in Netlify choose *Add new project > Import an existing project* and pick this repository. `netlify.toml` already holds the build command and folder.

The `dist` folder contains `_headers`, which blocks every outside connection (`connect-src 'none'`). Your data is never part of the build, and anyone who opens the site sees an empty app of their own.

## Day to day

1. **Upload.** Drop the workbook on the first screen, check the preview, and import. Each tab becomes a segment.
2. **Assign.** The Owner is blank to begin with. Type a name in any of these places and that person joins your team:
   - a whole tab: point at the tab in the sidebar and press the person icon
   - a filter: set filters, then *Assign these N*
   - ticked rows: use the bar at the bottom of the table
3. **Update your sheet.** *Export > Update my sheet* fills an Owner column on every tab and writes the cells you changed. Everything else stays as it was. Chrome and Edge can save over the original file; other browsers download an updated copy.
4. **Upload a newer version** whenever you like. Your edits and assignments stay, and anything changed on both sides is listed so you can choose.

The app opens in **Read only**. Switch to **Edit** to change, import, export or download anything. It returns to Read only after 10 idle minutes.

## Your data

- Stored in this browser only (IndexedDB). Clearing site data deletes it, so use *Settings > Download backup* regularly.
- Another browser or computer starts empty. Move data with a backup file.
- A passcode encrypts everything with AES-256-GCM. **A forgotten passcode cannot be recovered.**
- With no passcode, the stored data and backup files are not encrypted.
- `.gitignore` excludes Excel, CSV and backup files so lead data is not committed by accident.

## How values are worked out

| Value | Rule |
| --- | --- |
| Pharma status | "Done" is Contacted, blank is Not contacted |
| Connection, Last activity | Read from Notes; dates that belong to news are ignored |
| Follow-up due | Only when Accepted or Connected: Contacted +2 days, First +7, Second +14 |
| Companies | Counted once each, however many leads they have |

03/04/2026 is read as 3 April. Change this in *Settings > Date order in notes*.

## Tests

```bash
npm test
```

Browser tests drive the built app with its real headers, and need Playwright:

```bash
npm run build && npm run fixtures && npm run test:e2e
```

Test workbooks are generated and contain invented names only. They are never part of the app.

## Filtering, drilling and reports

- The same filter bar sits on Home, Leads, Follow-ups and Reports: Tab, Sector, Status, Owner and Date, plus one-tap lists such as *Contacted*, *Followed up* and *Follow-up due*.
- Open a sector from any chart or from the strip on the Leads page, and the Leads page lists exactly those leads. *List these N* on Home takes you there.
- For a report on one sector's followed-up leads: open Reports, pick the sector, tap *Followed up*, choose a template. *Save template* keeps the filters with it.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/lib` | Import, merge, filters, figures, export, encryption, storage |
| `src/stores` | State. Every change passes one function that refuses in Read only |
| `src/components`, `src/views` | Interface |
| `src/report` | PDF reports |
| `tests`, `scripts` | Tests, test data, local server |
