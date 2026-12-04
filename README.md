# Community Business Directory

A static page that lists community-recommended businesses. It reads the
**Public** tab of the directory spreadsheet (published to the web as CSV) and
renders it as a searchable, mobile-friendly A–Z list. No server, no build step.

## How it works

- `index.html`: page shell
- `style.css`: styles (light and dark)
- `app.js`: fetches the published CSV, keeps only the configured category, removes duplicates, renders the list

New entries in the Public tab appear on the page within about 5 minutes
(Google refreshes published sheets on its own schedule).

## Editing listings

- **Add / change / remove a business:** edit the Public tab in the spreadsheet. Nothing here needs to change.
- **Which listings show:** only rows whose Category starts with `CATEGORY_PREFIX` in `app.js` (currently `Auto`). Set it to `''` to show everything.
- **Change the sheet or form:** update `CSV_URL` / `FORM_URL` at the top of `app.js`.

## Security notes

- Only the Public tab is published; keep private columns (submitter emails, etc.) out of it.
- Everything in the Public tab is visible to anyone, both on this page and at the CSV link.
- All sheet values are HTML-escaped before display, and links are limited to http(s), `tel:`, `mailto:` and Google Maps.
- A Content-Security-Policy limits the page to its own scripts and to fetching from Google Sheets.
