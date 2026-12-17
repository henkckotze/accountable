# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. The review's findings belong in `docs/STATUS.md`: add them there first if they aren't. For the rest, look at what the person changed, chose or asked to redo, and at what the checks, hooks and tests reported during the build. If that isn't recorded, read the agent's session logs for this change or ask the person.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. To tell whether a mistake happened before, look in Seen once below and in the earlier changes' notes and reviews in `docs/STATUS.md`, not in their change folders.
3. Add each mistake seen for the first time to Seen once, in one line, with the branch it was seen on. When one happens again, step 2 corrects it, and its line goes.
4. Remove anything out of date, here and in the files step 2 names.
5. Record in `docs/STATUS.md` what this round changed and what it suggests to the person.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- (dark-mode) Tooling for one change, the screenshot runs in `e2e/shots/`, stayed in the repo with no mention in `docs/spec.md`, and writes into that change's folder.
- (dark-mode) `docs/spec.md` stated a rule more strictly than the code keeps it: no file but `index.css` holds a colour, while components use Tailwind's `text-white`.
- (dark-mode) `docs/STATUS.md` still said the spec and the plan were "not yet agreed" after the build.
- (dark-mode) The walkthrough by hand (spec 10) was still to do when the branch was reviewed.
