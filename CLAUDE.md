# britainelectsdotcom

The Britain Elects website, on GitHub Pages (glasgow46239.github.io/britainelectsdotcom/).

## Where things are
- `index.html` + `assets/home.js` / `home.css`: the homepage (polls widget, Substack feed, leaders).
- `assets/tracker.js`: **the one template** for every tracker page. Each page is an `index.html` with `<script type="application/json" id="tracker-config">`; the keys are documented at the top of tracker.js (type vi / leader / leaders, tracker, ranges, markers, compare, lead, askedAs, series, noOthers...).
- `assets/site.js`: shared header, footer and `BE_SITE.on()` (text colour on a fill). `assets/site.css`: shared styles; chart heights are in the CHART HEIGHTS block.
- Pages: `polls/` (index of trackers), `polls/westminster/`, `polls/leaders/` and `polls/leaders/<surname>/`, `polls/economy/`, `polls/rejoin/`, `polls/independence/`. The old top-level folders (`leaders/`, `economy/`, `eu/`, `independence/`) only forward to these.
- `TRACKERS` in `assets/site.js` is the one list behind the Polls drop-down and the index; add new trackers there.
- `watch/`, `about/`, `contact/`: plain pages styled by `assets/pages.css`. Watch is a JSON list in the page (keys at the top of `assets/watch.js`); Contact sends through Web3Forms (`data-key` on the form, `assets/contact.js`). `.pg-todo` marks a space still waiting for Bobby's words, pictures or links.
- `predicts/`: Britain Predicts, not a tracker page. `assets/predicts-model.js` is the seat model (copied from britainpredicts `iframe3_map.html`; keep the two the same), `assets/predicts.js` / `predicts.css` the page, `assets/constituencies-2024.geojson` the simplified seat boundaries.
- Data comes live from benma (`raw.githubusercontent.com/glasgow46239/benma/main/...`) and colours from the style guide.

## Rules that bite
- Change the template, not a page, unless only that page should change; check the poll tracker, a leader page and the leaders page still work after any tracker.js change.
- Bump the `?v=` on asset links in pages you touch, so browsers don't run an old tracker.js against new page settings.
- Check every change at desktop (1280) and phone (390) width; nothing may widen a phone screen.

## The Britain Elects system (same section in all four repos)

Britain Elects is Ben Walker's ("Bobby") UK poll aggregator. Four GitHub repos under glasgow46239:

| Repo | Job | Feeds |
|---|---|---|
| **parser** (private) | Pollster tables (xlsx, ods, pdf) and the hand-built legacy archive -> one long-format master archive (`master/archive/*.csv`) -> tracker CSVs | benma `data/*.csv` (Publish tracker data workflow) |
| **benma** | Smooths each tracker (`pipeline/smooth.py`, settings in `config/smoothing.json`), writes Datawrapper CSVs and the website's JSON (`trackers/<id>/data/page*.json`), fetches the Substack feed (`site/articles.json`). Nightly GitHub Action. | the website (read live from raw.githubusercontent.com), Datawrapper |
| **britainelectsdotcom** | The website (GitHub Pages): homepage, poll tracker, leaders, economy, EU, independence. One shared template, `assets/tracker.js`, configured per page by a JSON block. | readers |
| **style** | The style guide: `tokens.json` -> `be.css` / `be.js` (built by `build.py`), logos, map styles. Served at glasgow46239.github.io/style/ | every page and map project |

Data flows parser -> benma -> website; colours and type flow style -> everything.

### House rules (all repos)
- Work on a branch and open a pull request; never push to main. Bobby merges.
- Party names: General / Analysis / Shorthand (Conservative / the Conservatives / Con, Labour / Labour / Lab, Lib Dem / the Lib Dems / LDem, Green / the Greens / Grn, Reform / Reform / Ref, SNP / the SNP / SNP, Plaid Cymru / Plaid Cymru / PC, Others / the smaller parties / Oth).
- Colours only from the style guide (`BE.fill`, `BE.text`, `BE.on`, `--be-*`). Positive / negative = blue #2A6FB0 / orange #E07A1F (text #B35A0E); never green/red.
- Charts: 2.5px lines with a white halo, dark x baseline with ticks, light gridlines and no y axis line, end/hover markers white with a party-colour ring, labels in HTML not SVG text where possible. Figures in Roboto Mono, text IBM Plex Sans. Headlines Special Gothic 700, width 80 (90 under about 20px); headings outside the website may still be Plex Sans 700 at -0.02em. 5px corners, no pills.
- Tiles follow Britain Predicts: filled party colour, right-aligned heavy figures, label under a rule; text white or ink, whichever reads better (`BE.on`).
- Don't knows: voting intention uses headline figures (don't knows out); leader views, best party, PPM, EU and independence keep don't knows in. Never mix the two in one tracker.
- Like with like: a tracker only takes polls that offered the same choice (Preferred PM and best party are split by matchup).
- Open work lives in GitHub issues, so any conversation can pick it up. Link the issue in the PR.
