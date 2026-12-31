# britainelectsdotcom

The Britain Elects website: poll trackers built on one shared template.

## How it fits together

| Piece | Lives in | Does |
|---|---|---|
| Data | `glasgow46239/benma` | Nightly Action smooths the polls and `pipeline/export_page.py` writes `page.json` + `page-<group>.json` per tracker; `pipeline/articles.py` writes `site/articles.json` from the Substack feed |
| Look | `glasgow46239/style` | `be.css`, `be.js` and the logo files: colours, type, party names |
| Template | `assets/` here | `site.js` (header and footer), `site.css` (layout), `tracker.js` (cards, charts, comparison, articles) |
| Pages | e.g. `polls/westminster/`, `polls/leaders/burnham/` | A thin HTML file with its own headline, labels and ranges in `<script id="tracker-config">` |

A change to `assets/` or to the style guide reaches every page on the next load.

## Adding a tracker page

1. In benma, give the tracker's `config.json` a `"page"` block (see the docstring in `pipeline/export_page.py`).
2. Here, copy `polls/leaders/burnham/index.html` (leader) or `polls/westminster/index.html` (voting intention) to a new folder under `polls/`, fix the relative `assets/` paths, and edit the JSON in `tracker-config`: `tracker`, `headline` or `person`, `among`, `ranges`, `markers`, `note`, `articles`.
3. Add a line to `TRACKERS` in `assets/site.js`. That one list fills the Polls drop-down (`menu: true`) and the index at `polls/`.

## Watch, About and Contact

- **Watch**: add an episode or a channel link to the JSON block in `watch/index.html`; the first episode is shown large. A YouTube link plays on the page. The keys are at the top of `assets/watch.js`.
- **About**: plain HTML in `about/index.html`. Put pictures in the same folder.
- **Contact**: the form sends through [Web3Forms](https://web3forms.com). Put the access key in `data-key` in `contact/index.html`; while it is empty the form stays off.
- An orange dashed box (`pg-todo`) is a space still to fill in.

## Addresses

Every tracker lives under `polls/`; `polls/` itself is the index. The folders `economy/`, `eu/`, `independence/` and `leaders/` only forward old links to the new addresses.

## Chart heights

Set in `assets/site.css`, under "CHART HEIGHTS": `.tr-plot` (main chart) and `.tr-plot.cmp` (comparison chart), with a phone-size override in the media query below them. The charts redraw to whatever height the CSS gives.

## Page settings (`tracker-config`)

- `type`: `vi`, `leader`, or `leaders` (several leaders ranked; reads `source`, e.g. `site/leaders/`, which benma builds from `pages/leaders.json`)
- `tracker`: the benma tracker folder
- `headline` (vi), or `person` and `role` (leader)
- `among`: the label beside the dropdown
- `show`: switches parts of the page off (everything is on by default), e.g. `{ "groups": false, "cards": false }`:
  - `groups`: the "among" dropdown; `false` for the default group only, or a list of group ids to offer just those, e.g. `["overall", "scotland"]`. It hides itself when a tracker has only one group.
  - `cards`: the boxes above the chart
  - `changes`: the change figures in the boxes
  - `uncertainty`: the shaded range around each line
  - `polls`: the dots for individual polls
  - `ranges`: the time-range buttons (the chart stays on `defaultRange`)
  - `articles`: the Substack stories at the foot
  - `table`: a table of the latest polls under the chart. Off unless you set it: `true` lists 10, or give a number. A button opens up to 50. benma writes the polls for every tracker, so nothing else is needed.
- `axis`: the main chart's vertical axis. Leave it out to start at zero, use `"fit"` to close in on the lines and polls, or set the ends, e.g. `[30, 60]`.
- `ranges`: time-range buttons, each `{ "label", "from"? }` or `{ "label", "days" }` (counted back from the latest data); `defaultRange` is an index
- `seeAlso` (leader): `{ "label", "href" }`, a link under the cards
- `markers`: vertical lines, `[date, label, short label?]`
- `note`: method note; `{bw}` is replaced by the smoothing window
- `compare` (leader): `title`, `dek`, `ranges` in days, `foot`; wording via `whoLabel`, `whoPlural`, `dayPhrase` ("in office" / "as leader"), `axis`, `left` ("Left office" / "Stood down")
- `articles`: `{ "match": regex or null, "kicker", "party" }`
- `dataBase` (optional): where to read benma from; defaults to its `main` branch on GitHub

`?group=scotland` in the address opens a page on that group, if the page offers it.
