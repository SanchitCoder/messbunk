# MessBunk · a Swiggy concept by Team Astra

> Hostel students already paid for the mess, so they order on Swiggy mostly on bad-mess nights. Those nights are predictable, but today the orders arrive as dozens of separate deliveries at one gate. **MessBunk** batches them.

A fully working prototype for **Swiggy Food for Thought 2.0**. Four connected role screens (Student, Restaurant, Rider, Ops) run against one Express backend, driven by a **Demo Clock** so a 2-minute video can show an entire evening.

| Pillar | What the prototype does |
|---|---|
| **Mess Pulse (AI)** | Photograph the weekly chart or today's board → vision model extracts dishes → editable review → saved for the whole hostel. Hostel-mates rate tonight; the average is the **Mess Score**. |
| **Bunk Slots** | Dinner 8:30 PM (cutoff 6:30 PM), Late night 11:30 PM (cutoff 9:30 PM). ≥10 orders → one rider trip to the **MessBunk Point**; students collect with a 4-digit code. Fee falls as more join (₹30 → ₹15 → ₹5 → free). |
| **Slot Combos** | ₹79–129 combos from 4 fictional restaurants, with a prep sheet that locks at cutoff. |
| **Day scholars** | Lunch-break slot, 12:50 PM at the Academic Block Gate, cutoff 11:00 AM. No rating step. |

Everything about the campus (KIET Group of Institutions, Ghaziabad), restaurants, students and the 4-week history is **fictional / simulated** and labelled "Simulated data" in the UI.

---

## Quick start

```bash
npm install
cp .env.example .env        # works as-is: no key = AI mock mode
npm run dev                 # API on :3001, web on :5173
```

Open **http://localhost:5173**. Requires Node 20.11+ (developed on Node 24).

Other scripts

| Command | What it does |
|---|---|
| `npm run build` | Type-checks the server (strict) and type-checks + builds the client |
| `npm run ai:check` | With a key: verifies your configured Groq model IDs exist and runs a sample call |
| `npm run smoke -w server` | With the server running: walks the whole demo flow through the API (≈35 assertions) |
| `npm run reset-data` | Deletes `server/data/db.json` (re-seeded on next start). Or click **Reset demo** in the UI |

## Switching on Groq

1. Create a key at <https://console.groq.com/keys>.
2. Put it in `.env`: `GROQ_API_KEY=gsk_...`
3. Restart `npm run dev`. The top bar changes from **AI: mock mode** to **AI: Groq live**.
4. Optional sanity check: `npm run ai:check`.

The key is read **only on the server** (`server/ai.ts`); the browser never sees it and never talks to Groq.

### Models (cheapest that does the job)

Checked against the Groq docs (vision & models pages) on 2026-11-30:

| Task | Default | Why |
|---|---|---|
| Vision: read menu photos | `qwen/qwen3.8-27b` | The only production vision model listed; supports JSON mode with images ($0.80 in / $4.00 out per 1M tokens) |
| Text: nudges + demand explanations | `openai/gpt-oss-20b` | Cheapest production text model listed ($0.075 in / $0.30 out per 1M tokens). Tiny prompts, a few hundred tokens per call |

Groq changes its catalogue often. Override either in `.env` (`GROQ_VISION_MODEL`, `GROQ_TEXT_MODEL`) and run `npm run ai:check` to confirm the IDs exist for your key. Each AI call: JSON mode + zod validation → one retry (plain mode) → graceful fallback to the mock response, so a bad key, a rate limit or a model rename can never break the flow.

### `.env`

```
GROQ_API_KEY=
GROQ_VISION_MODEL=qwen/qwen3.8-27b
GROQ_TEXT_MODEL=openai/gpt-oss-20b
TRIP_COST_INR=40        # assumption used for "last-mile cost saved" on Ops
```

---

## Architecture

```
MessBunk/
├─ package.json            npm workspaces + concurrently
├─ shared/                 constants.ts  ← fee tiers, thresholds, clock presets (edit pricing here)
│                          types.ts      ← entities + API DTOs shared by server & client
├─ api/index.ts            Vercel serverless entry (exports the Express app)
├─ vercel.json             Vercel build + rewrites
├─ server/  (Express 5 + TypeScript via tsx, zod, groq-sdk; JSON file locally, Redis on Vercel)
│  ├─ index.ts             boot, seed-if-empty, routes
│  ├─ ai.ts                ALL Groq calls: extractWeeklyMenu, extractTodaysMeal, generateSlotNudge, explainDemand (+ mocks)
│  ├─ logic.ts             demo clock, slot state machine, orders, cutoff processing, nudges, menu-change verification
│  ├─ analytics.ts         ops KPIs, OLS regression, demand prediction, CSV
│  ├─ seed.ts              students, weekly menus, 4 weeks of simulated history
│  ├─ catalog.ts           hostels, restaurants, combos
│  └─ routes/              auth · menu · ratings · orders · restaurant · rider · ops · demo
└─ client/  (Vite + React 18 + TS + Tailwind + Recharts + Framer Motion + lucide)
   └─ src/ pages/ (student/*, Restaurant, Rider, Ops, Split) · components/ · lib/ (api, usePoll, image resize)
```

* **Live updates:** every screen polls the API every 3 s (`usePoll`) and also refetches instantly after any mutation, so Student/Restaurant/Rider/Ops stay in sync, even side by side (`/split`).
* **Demo Clock:** `{day, minute}` stored in the DB. Slot states, cutoffs, the 5 PM nudge and the countdowns all derive from it, never from the real clock. The clock only moves forward (or "Next day" / "Reset demo").
* **Slot state machine:** `upcoming → open → (cutoff) → preparing → ready → picked_up → arrived → completed`, or `failed` (<10 orders) / `empty`.
* **Fee logic:** the student pays items + the *current* fee at order time; at cutoff the final fee (by tier) is recomputed for everyone and the difference is refunded.
* **Security/quality:** zod validates every request body/query; strict TypeScript, no `any` in the API layer; pickup codes are never sent to the student before the rider marks "Arrived"; the rider API only reveals codes through the explicit demo helper.

### API (all JSON under `/api`)

| Area | Routes |
|---|---|
| Auth | `POST /auth/verify` · `POST /auth/hostel` · `GET /students/:id` |
| Menu | `GET /menu/weekly` · `POST /menu/weekly/extract` (image) · `POST /menu/weekly` (save) · `GET /menu/today` · `POST /menu/extract-today` (image) · `POST /menu/change` · `POST /menu/change/:id/report` · `POST /menu/change/:id/simulate-reports` |
| Ratings | `POST /ratings` |
| Slots & orders | `GET /slots` · `POST /orders` · `GET /orders` · `POST /orders/:id/decision` · `DELETE /orders/:id` · `POST /slots/:id/cutoff` · `GET /notifications` |
| Restaurant | `GET /restaurants` · `GET /restaurant/:id/prep` · `POST /restaurant/:id/ready` |
| Rider | `GET /rider/batches` · `POST /rider/batches/:slotId/picked-up` · `…/arrived` · `POST /rider/verify-code` |
| Ops | `GET /ops/metrics` · `GET /ops/predictions` · `GET /ops/export.csv` |
| Demo | `GET/POST /demo/clock` · `POST /demo/simulate-orders` · `POST /demo/simulate-campus` · `POST /demo/collect-bots` · `POST /demo/mark-ready` · `POST /demo/reset` |

---

## 🎬 2-minute demo script

**Prep (off camera):** `npm run dev` → open <http://localhost:5173> → top-bar **Demo clock** → **Reset demo** → close the panel. Clock reads *1:00 PM*. Browser at ~1440×900.

| Time | Screen | Exact clicks | What the viewer sees |
|---|---|---|---|
| 0:00 | **Student** | Onboarding: **Use demo email** → **Verify me** → **Continue** (Boys Hostel 2 is pre-selected) | Swiggy Student Rewards check, hostel pick, then *Tonight*: Mess Score **2.4** (red) |
| 0:12 | Student → Mess Pulse | **Mess Pulse** → tab **Weekly chart** → **Use a sample chart** → *(AI reads)* → **Save as Boys Hostel 2 default schedule** | Editable review table, toast "Saved for all of Boys Hostel 2 · +₹10 Swiggy Money" |
| 0:25 | Mess Pulse | Tab **Changed today?** → **Use a sample chart** → **Report this change** → **Demo: simulate 2 more reports** | Both versions with a **1/3 reports** chip → **Verified** |
| 0:38 | Student | Back arrow → tap **2★** on *Rate tonight's mess* | Mess Score ring updates |
| 0:45 | Top bar | **Demo clock** → **5:00 PM** | Slot opens; AI-written nudge banner slides into the phone |
| 0:52 | Student | **Order now** → **ADD** two combos → **View cart** → **Pay ₹…** | UPI-style payment, success animation, "Order placed" |
| 1:02 | Student → Tonight | **Demo: simulate 20 hostel-mates ordering** | Progress bar fills; fee drops ₹30 → ₹5 |
| 1:10 | Top bar | **Demo clock** → **6:29 PM** → **6:30 PM (cutoff)** → open **Track** | **Batch confirmed**, final fee ₹5, ₹25 refunded |
| 1:20 | **Restaurant** | Tab **Restaurant** (Tandoor Tales) | Locked prep sheet: item × qty, total orders, ready-by **8:10 PM**; **Print prep sheet** |
| 1:30 | **Rider** | Tab **Rider** → **Mark all restaurants ready** (demo helper; or each restaurant's *Mark batch ready*) → Clock **8:10 PM** → **Picked up batch** → Clock **8:30 PM** → **Arrived at gate** → **Show codes** | Route stepper, batch pickup, gate handover list with masked names |
| 1:45 | Student ↔ Rider | Student **Track** shows the big 4-digit code → Rider **Auto-collect other students**, then type the student's code on the pad | Progress "21/21 collected"; student sees **Order collected** with "saved ₹44 vs normal delivery" |
| 1:55 | **Ops** | Tab **Ops (Swiggy)** | Today's KPIs: **trips saved**, **₹ saved (assumption: ₹40/trip)**, slot fill, pickup time; Score-vs-orders scatter; weekday chart; tomorrow's demand with AI explanations; mess-skips view; **Export CSV** |

**Bonus beats**

* **Not enough orders:** on a fresh day, place one order, simulate only 3, jump to 6:30 PM → modal *"Not enough orders for a MessBunk batch"* with working **Switch to normal delivery (₹49)** and **Cancel for free** buttons.
* **Day scholar:** top-bar persona → *Demo Scholar*; Clock → **Next day** → **10:30 AM** → order → **11:00 AM (lunch cutoff)** → rider flow at **12:50 PM**.
* **All screens at once:** open **Live split**.

---

## Deployment

### Option A: Vercel only (recommended)

The whole project deploys to one Vercel project: the React app as static files, and the Express API as a single serverless function (`api/index.ts`). Because serverless functions are stateless, the demo database lives in **Redis (Upstash, free)** instead of a file.

1. Push the repo to GitHub.
2. Vercel → **Add New → Project** → import the repo. Leave *Root Directory* as the repo root. The settings in `vercel.json` are picked up automatically (framework preset: *Other*).
3. Before the first deploy, open the project's **Storage** tab → **Create Database → Upstash Redis** (free) → connect it to the project. Vercel adds the `KV_REST_API_URL` / `KV_REST_API_TOKEN` variables for you.
4. **Settings → Environment Variables**: add `GROQ_API_KEY` (and optionally `GROQ_VISION_MODEL`, `GROQ_TEXT_MODEL`, `TRIP_COST_INR`; see `.env.example`).
5. Deploy. The first request seeds the simulated campus data into Redis.

CLI alternative: `npm i -g vercel && vercel` then `vercel --prod`.

How it works / things to know
* `vercel.json` rewrites `/api/*` to the function and everything else to the SPA.
* Every API call first checks a tiny version key in Redis and reloads the full state only when another instance changed it, so polling every 3 s stays cheap (≈1 Redis read per second per warm instance). Upstash's free tier is plenty for a demo; for a long public session upgrade or reduce open tabs.
* Writes replace the whole document, so two simultaneous writes can overwrite each other. That's fine for a demo with one operator; a real product would use a proper database.
* Without Redis configured, Vercel falls back to per-instance memory, so state can differ between requests. Always connect Redis.
* The vision endpoints can take up to ~35 s with Groq, so the function allows 60 s (`maxDuration`). Request bodies are limited to ~4.5 MB on Vercel; photos are resized to ≤1280 px before upload so this is not an issue.
* Everyone using the deployed link shares one database and one demo clock, and anyone can press **Reset demo**. Share the link only with judges and teammates. The two AI upload endpoints are rate-limited (10/min/IP).
* **Never commit `.env`**; set secrets in Vercel's dashboard.

### Option B: any long-running Node host (Render, Railway, Fly.io)

One process serves the API and the built app, with a JSON-file database:

```bash
npm ci --include=dev && npm run build
NODE_ENV=production npm start             # serves everything on $PORT (default 3001)
```

On Render, create a **Blueprint** from the repo (`render.yaml`) and set `GROQ_API_KEY` in the dashboard. Free instances sleep when idle (first load 30–60 s) and lose the file on redeploy (the app simply re-seeds); use a persistent disk and `DB_FILE=/path/db.json` to keep data.

## What is real vs mocked

| Real | Mocked / simulated |
|---|---|
| Full order → cutoff → batch → prep sheet → rider → code handover state machine, persisted in `server/data/db.json` | Swiggy Student Rewards verification (any `@kiet.edu` email or ID photo passes; only the file name is stored) |
| Fee tiers, refunds, one-vote ratings, 3-report menu verification | UPI payment, Swiggy Money wallet, push notifications (shown in-app) |
| Groq vision/text calls, JSON mode, zod validation, retry, fallback | AI responses when `GROQ_API_KEY` is empty |
| Regression + prediction computed from the data | The 4 weeks of history, the 30 students per hostel and "hostel-mates" (bots), all restaurants and dishes |
| | Ops "last-mile cost saved" uses an **assumed** ₹40/trip; "mess skips" uses an assumed 1.6 skipped plates per order |

## Troubleshooting

* **Port in use:** `lsof -ti:3001 -ti:5173 | xargs kill`.
* **UI says "Can't reach the MessBunk API":** run `npm run dev` from the repo root (it starts both processes).
* **Want a clean slate:** top-bar clock → **Reset demo** (or `npm run reset-data` and restart).
* **Clock won't go back:** by design; use **Reset demo**.
