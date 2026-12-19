# Spec: Dashboard

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

How sales are going at a glance. The page header reads "Dashboard", followed by today's date. The figures cover all deals. "Last 12 months" means the current month and the 11 before it, and the current month is marked "so far".

**Figure tiles**, in one row:

| Tile | Figure | Small visual | Line below |
|---|---|---|---|
| Revenue won | Value of deals won in the last 12 months | A sparkline of revenue won each month | "From 30 deals won" |
| Open pipeline | Value of all open deals | One bar split by stage, in the stage colours, with a tooltip on each part | "30 open deals" |
| Expected revenue | Expected revenue of all open deals | A meter showing its share of the open value, which is also written beside the title ("42% of open value") | "Weighted by probability of close" |
| Win rate | Deals won as a share of deals won or lost, by close date, in the last 12 months | One bar split into won (Sea Green) and lost (Sea Mist) | "30 won, 15 lost" |

The Revenue won and Win rate tiles say "Last 12 months" beside their titles.

**Panels:**

- **Revenue won** (line chart): revenue won each month for the last 12 months. A tooltip on each point shows "Nov 2026: $84,000 from 3 deals".
- **Deals closed** (bar chart): the number of deals won and lost each month for the same 12 months, as pairs of bars.
- **Open pipeline** (the pipeline visual): one row for each open stage, showing the number of deals, the value and the expected revenue. Each row's bar is drawn in the stage's colour: a pale bar for the value, with a solid inner bar for the expected revenue. Totals for all open stages are shown at the bottom.
- **Sales funnel**: tapered bars for New, Qualified, Proposal, Negotiation and Won, each showing the value that reached that stage and its percentage of the value at New. It counts the deals created in the last 12 months. A deal counts at its current stage and at every stage before it, so each bar is no wider than the one above. A lost deal counts up to the stage it was in when it was lost, which comes from its stage history, and a deal created at Lost counts at New only. An open deal that moved back counts at its current stage and the stages before it, even if it once got further. The open value at each stage is in the Open pipeline panel.
- **Follow-ups**: two groups, "Overdue" (with a count in the alert colour), oldest first, and "Next 7 days", soonest first. Each item shows a checkbox to mark it done, the activity's type and description on one line, the contact or deal it relates to (as a link) and its date. Marking a follow-up done removes it from the panel and shows "Follow-up marked done" with an Undo button. When the panel is empty, it says "No follow-ups due in the next 7 days". Read only people see the items without checkboxes ([What each role sees](RBAC.md#what-each-role-sees)).
- **Recent activity**: the 10 newest timeline entries across the app, including stage changes and new customers. Each entry shows its icon, its text, the record it belongs to (as a link), who logged it if it's an activity, and its date and time.

The arrangement follows the mockup (see [The mockup](visual-design.md#the-mockup)):

1. The four tiles.
2. Open pipeline, three fifths of the width, beside Sales funnel.
3. Revenue won beside Deals closed, at equal widths. The Revenue won panel shows the 12-month total at its top right.
4. Follow-ups, three fifths of the width, with Overdue and Next 7 days side by side, beside Recent activity.

The dashboard reloads its figures after any change made in the app, and whenever the browser tab is brought back into view.
