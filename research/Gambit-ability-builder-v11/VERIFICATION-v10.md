# Gambit v10 · Verification and limits

[Open the guide](gambit-characters.html#formats) · [Review the study](formats-study/index.html) · [Check the local test log](source/verification-v10.log) · [Rebuild](source/README.md)

## What passed

| Area | Evidence |
| --- | --- |
| Built-in characters | Matched all 100 IDs, display names and alignment definitions. The browser showed an ability, timing and goal in all 500 comparisons. Six supporting roles were retained. |
| Gameplay | 23 existing Rust tests and seven new tests passed. Tests cover hidden information, the Oracle’s unmarked candidates, the Oathkeeper’s mixed pair, the Sleeper, changing lethality, last-office victory, two-sided charms, the Chancellor and defense of the Marshal. Clippy and formatting checks passed. |
| Browser and native rules | All 507 decisions and 4,096 seat views agreed on five replayed games. The embedded engine also completed 1,500 games with 5–10 seats and 250 example games. |
| Character study | Two builds reproduced the same 401,600 simulation outcomes. The guide agreed with 3,575 role descriptions and 2,308 sampled game results across 689 setups. Directed tests checked the Dissenter in two formats, Sanctuary blocking an allied strike and the Cartographer’s private observation. |
| Editing and saves | Tested assignments, alternate sides, lineup copying, timing and victory edits, drafts, imports, rewind and protected legacy recordings. Synthetic v9 data restored with its named copy intact. The draft alone was upgraded. The separate legacy transfer and 24 classic scripts passed. All 241 checksums in the existing v9 release still match. |
| Report | Offline Chromium checks covered all five starter details, 500 primary rows, search, filters, interaction details, setup download and widths from 320 to 1,290 pixels. |
| Multiplayer | The room adapter verified 704 eight-seat configurations, including 106 roles in five formats and 174 alternate sides. The local suite passed 41 browser checks and 59 enabled workspace tests during integration. All seven affected multiplayer browser tests, 11 adapter tests, TypeScript checks and the local hosted build passed again on the final rules. |

## Reading the evidence

A valid deal demonstrates that a role can be assigned. An activity marker may include a clue or shared duty. Neither demonstrates that every possible trigger fired. The [method](formats-study/README.md) reports the three follow-up rosters, repeated starting roles, test seeds and comparisons. Starter results use 10,000 games each and the preset decision policy. Human groups may play differently. The [classic lab](balance/index.html) uses different rules and strategies.

The pilot revealed that an automatic Chancellor could veto every election and deputies could vote to execute the public Marshal. The corrected chooser uses private clues and the public office. The veto applies to a single proposal. The [pilot records](source/formats-pilot.json) are separate from the study totals.

The tests ran locally in isolated browser profiles. They did not contact live authentication, send texts or deploy an application. The unrelated offline GoTrue fixture remained skipped. Vite completed with a bundle size warning. Physical devices and browsers outside Chromium were not tested.
