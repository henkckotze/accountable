# Mockups

Three looks for the dashboard and the pipeline, following `docs/spec.md` and the brand skill.

**Chosen: `2-midnight.html`**, on 15 Dec 2026, for its board layout. The app is built to look like it. The spec records the choice and the reason under "Chosen mockup" in section 6.

Open an HTML file in Chrome (no server needed) and use Dashboard and Pipeline in the top bar. Cards can be dragged and follow-ups ticked, so you can watch the figures change. Nothing is saved, and the other sections are not mocked up.

| Mockup | Idea |
|---|---|
| `1-classic.html` | The spec's suggested arrangement. A quiet top bar on the page colour, plain figure tiles, and board columns that sit straight on the page. |
| `2-midnight.html` | A Midnight top bar. Each figure tile has a small visual, the open pipeline comes first, and follow-ups are split into two columns. Board columns are headed by white panels, and cards lead with the value. |
| `3-workbench.html` | A white top bar with the wordmark in Instrument Serif. The figures sit in the page header, one panel lines up revenue won and deals closed by month, and a rail holds follow-ups and recent activity. Board columns are tinted in their stage's colour, and cards show the probability as a bar. |

Each mockup has two screenshots, 1440 pixels wide: `-dashboard.png` is the whole page with the revenue tooltip showing, and `-pipeline.png` is a 1440 x 900 window.

`shared/` holds what all three use: the sample data, formats, charts and drag and drop. Today is fixed at 15 Dec 2026. The fonts load from Google Fonts, so the mockups need an internet connection. The app will bundle them.
