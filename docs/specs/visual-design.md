# Spec: Visual design

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

The brand skill comes first, ahead of any general design guidance. This file applies it to the app's screens.

## The mockup

The app looks like mockup 2, Midnight, one of the three in `docs/mockups/`. Its files are `2-midnight.html`, `2-midnight-dashboard.png` and `2-midnight-pipeline.png`. [Layout and navigation](common.md#layout-and-navigation), [Dashboard](dashboard.md) and [Pipeline](pipeline.md) describe its layout. The mockup is in light mode. Dark mode has no mockup of its own: it's the same layout in the dark colours (Dark mode, below).

It was chosen for the board's layout. Each column is headed by a white panel with its total value, its expected revenue and a meter, and each card leads with the deal's value and probability. The rest of the mockup comes with it: the Midnight top bar, a small visual in each figure tile, and the open pipeline first on the dashboard. It has no Instrument Serif accent, which the rule below allows.

The mockup shows the look, not every behaviour. Where it and this spec differ, the spec wins. For example, the app bundles its fonts, saves each move and lets keyboard users move cards, its sales funnel counts only the deals created in the last 12 months, and its top bar ends with the search box and your menu, which the mockup doesn't have.

## Fonts

- **Instrument Sans:** headings, body text, labels and controls. Page titles are 28px semibold, panel titles 16px semibold, body text 14px and small text 12px.
- **JetBrains Mono:** money, percentages, counts and figures, with tabular digits so columns of numbers line up. Dashboard tile figures are 32px.
- **Instrument Serif:** at most one accent per screen, such as a tagline next to the wordmark. It's never used for figures, labels or controls.

All three are bundled with the app (the Fontsource packages, which contain the same files as Google Fonts) and are never fetched from Google: the app serves them from its own address.

## Colours

These are light mode's colours. Dark mode swaps some of them for its own (Dark mode, below).

| Name | Fill | Text on it | Small text on white | Used for |
|---|---|---|---|---|
| Midnight | `#073B4C` | White | `#073B4C` (12.1:1) | Ink, the Negotiation stage |
| Sea Green | `#06D6A0` | Midnight (6.4:1) | `#037A5B` (5.3:1) | Main buttons, the Won stage, revenue won, customers |
| Marigold | `#FFC145` | Midnight (7.5:1) | `#8A5A00` (5.9:1) | The Qualified stage and status |
| Coral | `#F78C6B` | Midnight (5.1:1) | `#B4461F` (5.5:1) | The Proposal stage |
| Cerulean | `#118AB2` | Large text only | `#0D6E8E` (5.8:1) | The New stage, leads, links, focus rings |
| Raspberry | `#EF476F` | Large text only | `#C8264F` (5.5:1) | Late, overdue, delete |
| Sea Mist | `#CDD8DB` | Midnight (8.3:1) | n/a | The Lost stage, lost bars, quiet fills |
| Muted ink | n/a | n/a | `#4F6D78` (5.5:1, 5.0:1 on the page) | Secondary text, axis labels |

- **Contrast:** the bright colours fill large areas, dots, bars and chart lines. Small text uses the darker shade in the "Small text on white" column, and every one of those measures 4.5:1 or better. Several bright pairs fall short of that: white on Cerulean is 3.96:1, white on Raspberry 3.62:1, Sea Green on white 1.89:1 and Marigold on white 1.62:1.
- **Stages:** New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green and Lost Sea Mist. There are six stages and five brand colours, and Raspberry is kept for alerts so late deals and overdue follow-ups stand out, so Lost is grey. Sea Green means "won" everywhere: on the board, in the charts and for customers.
- **Contact status:** Lead Cerulean, Qualified Marigold and Customer Sea Green, matching the stages they correspond to.
- **Roles:** Admin Sea Green, Read and write Marigold and Read only Coral, the brand's three colours for three things side by side. The role badges appear only on the Users page, where no stage or status is shown, so they don't compete with those meanings. Your menu names your role in muted ink, with no badge.
- **Activity types:** Note, Call and Email use different icons in muted ink, on a square of the page colour. They don't have colours of their own, so colour keeps its meanings of stage, status and alert.
- **Badges:** a pill in a pale tint of the colour, with a solid dot and Midnight text.
- **The Late and Overdue labels:** solid `#C8264F` with white text, so they stand out from the stage badges.
- **Buttons:**
  - The main button is Sea Green with Midnight text.
  - Other buttons are white or pale grey with Midnight text.
  - A button that deletes is `#C8264F` with white text.
- **Focus:** a 2px Cerulean ring on everything that can take keyboard focus.
- **The top bar's controls**, the same in both modes, like the rest of the top bar:
  - The search box is 36px tall, with 8px corners, filled with `#235F73`. Its text is white (7.1:1) and its icon and placeholder are Sea Mist (4.9:1).
  - Your menu's button is a 36px circle in Sea Mist, with your initials in 13px semibold Midnight (8.3:1). It turns white on hover.
  - Their focus rings sit 2px outside them, on the Midnight bar, where Cerulean measures 3.0:1.

## Surfaces and shapes

- **Page and panels:** the page background is `#F0F4F5`. Panels and cards are white, with rounded corners (16px for panels, 12px for cards and 8px for controls) and no outline.
- **Borders:** no border on just one edge of a panel or card, such as a coloured stripe on a late card, and no single line across the top of the page. Inside a table, rows can be separated by a faint line.
- **Shadows:** only on dialogs, menus and the card being dragged.
- **Gradients:** at most one, the faint fill under the revenue line.
- **Spacing:** an 8px grid. Panels have 24px of padding, with 24px gaps between them.
- **Motion:** short transitions of about 150 ms. Dropped cards settle into place, and there's nothing that moves for decoration.

## Charts

- Horizontal gridlines are light, and there are no vertical gridlines or chart borders.
- Axis labels are 12px muted ink, and the figures are in JetBrains Mono. Value axes use clean steps, such as 0, $50K, $100K and $150K.
- Every chart has a tooltip, and a legend wherever there's more than one series.
- Colours follow the meanings above: revenue and won in Sea Green, lost in Sea Mist, and stages in their own colours. No colour is left to speak alone: the stage rows are named, and every shape has a tooltip.
- Charts don't animate, and each one has a table for screen readers.

## Dark mode

The app has two modes: light mode, the default, which the rest of this spec describes, and dark mode, for people who prefer a dark screen. The theme chooses between them: Light, Dark, or System, which follows the device.

**Choosing the theme**

- The theme is chosen under Theme in your menu ([Your menu](common.md#your-menu)): Light, Dark or System, with a tick beside the current choice.
- System uses dark mode when the device is set to dark, and light mode otherwise. When the device's setting changes, for example when it switches to dark in the evening, the app follows at once.
- A choice switches the whole app at once, without a reload: every section, chart, dialog, menu, tooltip and message. Colours don't fade from one mode to the other.
- The choice is kept in the browser's local storage, under `accountable-mode`, as `light`, `dark` or `system`. It survives a refresh, closing the browser, restarting the app and signing out. Chrome and Edge each keep their own choice. It isn't stored with the data, so it isn't shared between a person's devices and `npm run seed` leaves it alone. A tab that's already open keeps its choice until it's reloaded.
- The theme is Light when nothing is stored, when anything other than `dark` or `system` is stored, or when the storage can't be read, with no error in the console. A choice stored before System came, `light` or `dark`, carries on.
- A small script in `index.html` reads the choice, and for System the device's setting, and sets the mode before the page is first painted, so a page in dark mode never flashes light while it loads. This includes the sign-in screen.

**Colours**

The screens in the area files, and this file, name light mode's colours. In dark mode, each colour in this table is swapped for its dark counterpart. Where the spec says a surface is white, as for the pipeline's column headers and pills, dark mode uses black. White text stays white. Only colours change: the layout, fonts, sizes, spacing and shapes are the same in both modes.

| Used for | Light mode | Dark mode | Dark mode text contrast on black, the page and Midnight |
|---|---|---|---|
| Page background, and fills in the page colour, such as quiet buttons and the activity icons' squares | `#F0F4F5` | `#04232E` | |
| Panels, cards, pills, fields and other buttons | White | Black `#000000` | |
| Dialogs, menus, popovers, pickers, calendars and messages | White | Midnight `#073B4C` | |
| Top bar and tooltips | Midnight | Midnight | |
| Ink | Midnight | Sea Mist `#CDD8DB` | 14.4:1, 11.2:1, 8.3:1 |
| Secondary text, axis labels | Muted ink `#4F6D78` | `#93ABB4` | 8.7:1, 6.8:1, 5.0:1 |
| Sea Green small text | `#037A5B` | `#5CE6C0` | 13.5:1, 10.5:1, 7.8:1 |
| Marigold small text | `#8A5A00` | `#FFD27A` | 14.8:1, 11.5:1, 8.5:1 |
| Coral small text | `#B4461F` | `#FFA88C` | 11.2:1, 8.7:1, 6.5:1 |
| Cerulean small text, links, focus rings | `#0D6E8E` (rings `#118AB2`) | `#5EC4E8` | 10.5:1, 8.2:1, 6.1:1 |
| Raspberry small text: late, overdue, field errors | `#C8264F` | `#FF7A98` | 8.5:1, 6.6:1, 4.9:1 |
| The Negotiation stage | Midnight `#073B4C` | Light Midnight `#8FB8C8` | |
| The Lost stage, lost bars | Sea Mist `#CDD8DB` | Dim grey `#4D6168` | |

- **The same in both modes:** the fills for New (Cerulean), Qualified (Marigold), Proposal (Coral) and Won (Sea Green); the top bar, with its white wordmark, Sea Mist sections and Sea Green pill; the logo; the main button, Sea Green with Midnight text; and the delete button and the Late and Overdue labels, `#C8264F` with white text (5.5:1). Text on a bright fill stays Midnight.
- **Stages:** in light mode Negotiation is drawn in the ink colour, so in dark mode it takes a light Midnight that stays clear on black (9.9:1). Lost stays the quiet stage: a dim grey (3.2:1 on black) takes the place of Sea Mist, which would otherwise be the brightest stage on a dark page. The contact statuses keep their colours, because none of them uses Midnight or Sea Mist.
- **Contrast:** the rules under Colours apply unchanged. In dark mode, small text measures 4.5:1 or better on every surface it can sit on: black, the page and Midnight. Field borders and checkbox outlines measure 3:1 or better against their surface.
- **Midnight as a fill:** where light mode fills a shape with Midnight rather than writing text in it, as for the Expected revenue tile's meter and a table's current page button, dark mode fills it with Sea Mist, following the ink colour, and text on it is Midnight (8.3:1).
- **Raised surfaces:** a shadow barely shows on a dark page, so dialogs, menus, popovers, the pickers, the calendars and messages are Midnight rather than black, which keeps them apart from the black panels behind them. They keep their shadows, in black, and gain a faint 1px edge, `#235F73` (1.7:1 on Midnight), so a menu, picker or calendar that opens inside a dialog stays apart from it. Light mode has no edge. The backdrop behind a dialog darkens the page with black instead of Midnight.
- **Tints:** badges, the probability pills and the pale bars of the meters and the pipeline visual are tints of their colour. In light mode the colour is mixed with white. In dark mode it's mixed with black, at about 22% for badges and pills and 40% for pale bars, and the text on a tint is Sea Mist, at 9.5:1 or better.
- **Lines and quiet fills:** gridlines, row separators, the stage track's steps not yet reached, hover fills and loading placeholders are dark greys in dark mode, as faint against black as the light ones are against white. The page declares its colour scheme (`color-scheme`), so the browser's own scrollbars turn dark too.
- **Charts** use the same swaps: revenue and won in Sea Green, lost in the dim grey, stages in their dark-mode colours, axis labels in the dark secondary text colour, and Midnight tooltips. The faint fill under the revenue line stays the only gradient.

## Writing

The app's text is plain business English with short labels, such as "New deal", "Log activity" and "Save changes". It has no exclamation marks and no jargon. Messages say what happened and, if something went wrong, what to do next.
