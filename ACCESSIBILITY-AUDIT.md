# coci accessibility audit script

This is the task script for a real audit. It is not a finished audit. No results
are filled in until 3 to 5 people run it.

## Who to invite

- At least one screen-reader user.
- At least one keyboard-only user.
- At least one person using a phone with large text or a small screen.
- A mix of students who have not seen coci before.

## What to prepare

- A test account with a saved plan, pantry rows and one household.
- A second account to test a group-board invite.
- A phone with TalkBack or VoiceOver, and a desktop browser.
- A timer and a place to record task time, blockers and quotes.

## Tasks

Give each person the tasks in this order. Do not explain the interface first.

1. Find the pantry and add an item with a use-by date.
2. Make a one-day plan around the pantry. Find the shopping list and read the
   estimated total.
3. Open a saved plan and swap lunch with dinner.
4. Start Cook mode. Move to the next meal without using the mouse.
5. Create a household, copy the invite code, and read the member list.
6. Seat a second cook on a shared board, then claim one shopping line.
7. Open Settings and turn on push reminders.
8. Sign out and sign in again.

## What to record

- Task completed: yes or no.
- Time taken.
- Where the person stopped or backtracked.
- Screen-reader announcement problems: missing label, wrong role, repeated
  announcement, focus lost.
- Keyboard problems: unreachable control, invisible focus, focus trap, Escape
  does not close a dialog.
- Contrast or zoom problems at 200 percent.
- One quote per problem, in the person's own words.

## Severity

- **Blocker:** the task cannot be finished.
- **Serious:** the task is finished with help or a long workaround.
- **Minor:** the task is finished but the label or order is confusing.

## Pass rule

The audit passes when no blocker remains, every serious finding has an owner and
a date, and the fixes are re-tested with at least one of the original people.

## Known limits

- Automated checks do not replace this script.
- The app uses a canvas-free layout, so zoom and reflow still need a manual look.
- Motion is already reduced through `prefers-reduced-motion`; confirm it on a
  real phone with the setting on.
