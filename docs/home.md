# Home

Page in `src/pages/HomePage.vue`, widgets in `src/components/home/`, the numbers in
`src/shared/applicationStats.ts` and `needsAttention.ts`. Behaviors are HOME-* in `features.md`.

**The page is a week, not a report** (sc-469). Stats change slowly and suggest no action, so they sit
last, under "This search so far". What leads is what the user does this week: the goal, a
Monday-to-Sunday board, and what waits on them. The alternatives were a goal hero over an agenda
list, a plain checklist, and no Home page at all with the goal only in the sidebar.

**The goal is in the sidebar as well as on Home** (`SidebarGoal.vue`): it is the one number worth
seeing from every page, and applications are added on Applications, where Home's band can't be seen.
Both read `useGoalProgress()` in `composables/goal.ts`, so they can't disagree. With no goal the
sidebar shows nothing and Home's band carries the prompt to set one.

**A step dated now moves the clock rather than the rule** (sc-831). The shared clock (`composables/now.ts`)
ticks once a minute, so a step just added was later than "now" and didn't count. The application store ticks
it early when it takes in a step whose time has passed. Counting steps a little later than the clock would
have let one still to come count, and ticking on every store write would re-render every card.

**The board is always a week, whatever the goal's period.** Only the band follows the period. A
daily or monthly goal still plans in weeks, and a month of columns would not fit.

**Past days show what happened, not only what was sent**: every dated step lands on its day, so a
rejection or an interview fills a past column. Saved steps are left out as noise, and an Applied step
that has gone out is left out because the application's "sent" entry already stands for it.

**"Waiting on you" is cards in a fixed order, capped at eight**: offers, then "Did this happen?",
then follow-ups. Follow-ups can be many and would push the other two past the cap. "Did this
happen?" is answered in place, since a step already stores happened or not.

**"Followed up" logs a step rather than dismissing or snoozing the card** (sc-470). The step shows on
the timeline and the board, so the history says when the user chased, and it needs no new column.
Being activity, it restarts the follow-up wait (the card returns if the follow-up goes unanswered)
and the ghost wait: a company just nudged gets a fresh window. Its title names the step chased, so
the history reads on its own. A dismiss flag and a snooze date were the alternatives; both hide the
card without recording anything, and "not now" is rare enough to leave out. Why it is a kind:
`applications.md`.

**"Work search report" sits in "This search so far"'s header** (sc-498, `applications.md`): the
report is this search's record, like the stats under it, and that header shows however few
applications there are. A text button, not an icon like "Export events": someone on a claim has to
find it without knowing it exists.

**Empty parts hide rather than explain themselves.** "Waiting on you" vanishes when empty, and under
5 sent applications the four stat cards are one sentence: a card that only asks for more data is
noise on a page meant to be read at a glance. "After this week" is the exception. It stays, reading
"Nothing scheduled after this week.", because "Export events" (sc-424) lives in its header and exports
past and present steps too, so it has to be reachable in a week with nothing ahead.

**Caps are for the first glance, not limits.** A board column shows six entries and "Waiting on you"
eight cards, each with an "and N more" that shows the rest, so the sidebar's count never names a card
the page can't reach.

**The board tints by the same rule as "After this week"** (`isUpcomingStep`): from today on, not
happened, and its time not yet passed. A timed step that passed unmarked is a "Did this happen?" card
instead, and tinting it too would say it is both ahead and overdue.

**Home's Add goes through Applications** (`addRequested` in the application store): the Add dialog,
the finished-search prompt and the tab that opens afterwards all live on that page.

## Known gaps

- This week's steps have no "Add to calendar" on the board; only "After this week" rows do. A board
  entry is too narrow for the button, so the step has to be opened first.
