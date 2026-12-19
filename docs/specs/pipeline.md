# Spec: Pipeline

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index. The rules for changing a deal's stage are in [Deals](deals.md#changing-a-deals-stage).

- **Header:** "Pipeline", then the open value, expected revenue and number of open deals, each in a white pill, then a "New deal" button at the right.
- **Columns:** one for each of the six stages, in order, filling the width of the window. Each column is headed by a white panel showing a dot in the stage's colour, the stage name, the number of deals, and their total value in 18px figures. Open columns also show "Expected" with their expected revenue, and a meter: a pale bar in the stage's colour, filled solid for the expected revenue's share of the value. The Won and Lost columns say "All deals won" and "All deals lost" in its place. A "+" button in each header opens the deal form with that stage filled in. The cards sit on the page background under the header. The board shows every deal, including every won and lost one, and each column scrolls on its own.
- **Cards:** each card leads with the value, in 16px figures, and the probability, in a pill tinted with the stage's colour. Below them are the deal name (up to two lines), the organization and the main contact, then, under a faint line, the close date. A late card shows its close date in the alert colour, with a "Late" label at the right. Clicking a card opens the deal.
- **Dragging:** a card can be dropped anywhere in any column, including higher or lower in its own column and in the empty space below a column's last card, and it stays where it was dropped. The board's and the columns' figures change the moment the card lands. The move is then saved in the background. If saving fails, the card goes back and "Couldn't move the deal. Try again." appears. If two moves are saving at once and one fails, only that card goes back. The columns scroll by themselves when a card is dragged near their top or bottom edge. Keyboard users can move cards too: Space picks up a card, the arrow keys move it, Space drops it and Escape cancels. Enter opens the card's deal.
- **After a move**, on the board:
  - To Won: "Marked as won. Close date set to 15 Dec 2026. Sarah Chen is now a customer." The last sentence appears only if the contact wasn't a customer already.
  - To Lost: "Marked as lost. Close date set to 15 Dec 2026."
  - Out of Won or Lost, when the close date has passed: "Brightline renewal is open again, and its close date has passed.", with an "Edit deal" button.

  A stage changed in the edit form shows "Deal updated", as any other edit does.
- **New deals** go to the top of their column.
- **Read only:** no "New deal" button and no "+" in the headers, and cards can't be dragged. Clicking a card, or Enter, still opens the deal ([What each role sees](RBAC.md#what-each-role-sees)).
