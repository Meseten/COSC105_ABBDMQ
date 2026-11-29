# coci: what to build next

A backlog grounded in what the code already does, ordered by the gap it closes.
Nothing here is shipped unless the Status column says so.

## Near term, high value

| Feature | Why it matters | Work | Status |
|---|---|---|---|
| Auth and quota on the AI routes | Anyone with the URL could spend the Gemini key today (S1 in `SECURITY.md`) | Verify the bearer token, key the limit on the user id, keep a daily cap | done |
| Photo bucket limits | The public bucket accepts any size and type (S2) | One `storage.buckets` update plus a server-side re-check | planned |
| Working like state | `plan_likes` has no SELECT policy, so hearts never fill (S5) | One policy | planned |
| Install prompt | `PRD.md` promises it, no `beforeinstallprompt` handler exists | Small component, hidden when standalone | planned |
| Web push for the bell | Notifications only exist inside the app | VAPID keys, `push` handler in `sw.js`, a `push_subscriptions` table, a send step after `notify()` | planned |
| Client photo resize | Uploads are raw files up to 8 MB, slow on mobile data | Canvas downscale to 1600 px and re-encode before upload | planned |
| Pull to refresh and infinite scroll | The board uses a load-more button | IntersectionObserver plus a touch pull gesture on `/community` | planned |
| Web Share | Sharing a board means copying a URL | `navigator.share()` with a copy fallback on board and plan screens | planned |

## Product depth

| Feature | Why it matters | Work |
|---|---|---|
| Cook Mode | Cooking with wet hands needs one step per screen, big type, screen kept awake | Full-screen step view over a saved plan, Wake Lock API |
| Cooked-this pantry deduction | The pantry feeds the planner but never shrinks | "I cooked this" subtracts the used ingredients with a confirm sheet |
| Budget actuals | The budget is an estimate with no feedback loop | Record a grocery trip total, compare with the plan estimate, keep a running month |
| Recipe import from a link | Cooks already have recipes elsewhere | Paste a URL or text, LLM extraction into `personal_recipes` with the same schema gate as plans |
| Barcode pantry entry | Typing 30 ingredients is the slowest part of setup | `BarcodeDetector` where available, manual fallback |
| Collections on the shelf | Saved boards are one flat list | Named collections over `board_saves` |
| Comment likes and mentions | Replies exist, approval signals do not | `comment_likes` table, `@name` resolution in the composer |
| Offline write queue | Offline only reads today | Queue likes, comments and ticks in IndexedDB, flush on reconnect |
| Data export | RA 10173 portability is promised in prose | One JSON download of plans, pantry, recipes, posts and comments |
| Weekly recap | XP and streaks exist but never report back | Sunday summary card on `/profile` |

## Polish and platform

| Feature | Why it matters | Work |
|---|---|---|
| System theme option | The toggle only offers light and dark | Third state that follows `prefers-color-scheme` |
| Search history and suggestions | Search starts from a blank box | Recent queries in local storage, top tags as chips |
| Avatar cropping | Uploads are whatever the camera produced | Square crop sheet before upload |
| Report auto-hide | Moderation is fully manual | Hide a post after N distinct open reports, restore on dismiss |
| Group boards | "comares" is the audience, but plans are single-owner | Invite by handle, shared edit rights, per-cook notes |
| Nutrition estimate | Students ask what a dish costs them in calories | Optional per-dish estimate, labelled as an estimate |
| Tagalog copy pass | The audience is Filipino students | Extract strings, add a `tl` dictionary, language switch in settings |

## Deliberately not planned

- Barcode price lookup and store integration: no reliable public price feed for
  palengke goods, and invented prices would break the honesty rule.
- Native iOS and Android builds: the installed PWA covers the demo and the
  course requirement.
- A second LLM provider: the failover chain already covers model retirement.
