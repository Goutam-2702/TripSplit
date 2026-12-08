# TripSplit — Collaborative Group Trip Planner & Smart Expense Settlement

TripSplit is a full-stack, mobile-first collaborative web application built for planning multi-stop group trips, tracking shared expenses with timeline-aware eligibility (late joiners and early leavers), and settling debts using a deterministic minor-unit financial engine.

---

## Overview

Group trips rarely follow a simple A-to-B path. Friends join mid-trip, leave early, insert stops along the way, switch between trains, cabs, and buses, and pay for shared bookings upfront. **TripSplit** unifies:

- **Multi-Stop Route Planning** with interactive Leaflet + OpenStreetMap visualization and per-leg travel modes
- **Role-Based Group Collaboration** with shareable invite links/codes, join/departure timestamps, and optimistic concurrency protection
- **Timeline-Aware Expense Tracking** supporting Equal Splits, Exact Amount Splits, Fixed/Prepaid costs, and receipt uploads
- **Deterministic Financial Engine & Debt Simplification** using integer minor units (paise/cents)
- **End-of-Trip Analytics & Settlement Reports** with interactive Recharts visualizations, CSV export, and printable PDF reports

---

## Core & Extra Features

### Mandatory Features Implemented
1. **Authentication & Profiles**: Sign up, sign in, sign out, persistent HTTP-only JWT cookie sessions (`jose` + `bcryptjs`), customizable profile name/avatar color/URL, and server-side route protection.
2. **Trip & Group Management**: Create trips with origin, destination, dates, currency, and budget. Shareable invite link (`/join/[code]`) and join code. Tracks `joinedAt`, `leftAt`, `status` (`ACTIVE`, `LEFT`, `REMOVED`), and roles (`ADMIN`, `MEMBER`) enforced on the backend.
3. **Multi-Stop Route Planner**: Unlimited stops, insert stops between existing stops, reorder stops up/down, edit/delete stops, per-segment travel mode (`Car/Cab`, `Bus`, `Train`, `Flight`, `Bike/Two-wheeler`, `Walking`), planned arrival/departure, duration, and notes.
4. **Expense Tracking**: Categories (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`), `Equal` and `Exact` splits, fixed/prepaid flag, payer participation without self-debt, and strict exact-sum validation.
5. **Late Joiners & Early Leavers**: Centralized backend eligibility service (`src/lib/finance/engine.ts`) automatically excludes members from expenses before their `joinedAt` or after their `leftAt`, with explicit Trip Admin override support (`explicitInclude`).
6. **Live Balances & Debt Simplification**: Real-time Total Paid, Actual Consumed, Net Balance, and minimized settlement transfers eliminating circular debts (`A → B → C → A`).
7. **Trip Closure & Analytics**: Trip Admin can close the trip to lock the ledger and generate category donut charts, daily spend trends, paid-vs-consumed comparisons, and settlement tracking (`PENDING` / `PAID`).
8. **Concurrency Safety**: Optimistic locking via `Trip.version` and `Expense.version` prevents silent overwrites when multiple members edit concurrently (`409 VERSION_CONFLICT`).

### Extra Features Implemented
- **Interactive Leaflet Route Map**: Renders numbered stop markers and color-coded travel-mode legs on OpenStreetMap.
- **Smart Stop Suggestions**: Built-in curated attractions & local food suggestions for major destinations (Delhi, Jaipur, Ajmer, Pushkar, Udaipur, Goa, Manali, Varanasi, Patna, and more) with zero external paid API dependency.
- **Pre-Filled Rajasthan Demo Trip (`/demo`)**: 1-click evaluator mode reproducing the `Delhi → Jaipur → Ajmer → Pushkar → Udaipur` scenario with late joiner Neha (Day 4) and persona switching (Admin / Late Joiner / Member) + Reset button.
- **Trip Budget Tracking & Smart Insights**: Most expensive day, highest category, top contributor, average cost/person, and budget utilization bar.
- **Receipt Image Uploads**: Attach PNG/JPG/WEBP receipts to expenses (`/api/uploads`).
- **Activity Feed**: Real-time log of member joins/departures, stop insertions, travel-mode updates, expenses, and paid settlements.
- **CSV & Printable PDF Export**: Downloadable full ledger & settlement report (`/api/trips/[tripId]/export`) and print-friendly layout (`window.print()`).

---

## Technology Stack

- **Framework**: Next.js 16 (App Router, TypeScript, React 19)
- **Styling & UI**: Tailwind CSS v4, Radix UI primitives, Lucide Icons
- **Database & ORM**: PostgreSQL + Prisma ORM (`@prisma/client` v6) — includes embedded PGlite mode (`pglite://`) for zero-setup local development and standard `postgresql://` for production
- **Authentication**: `bcryptjs` password hashing + `jose` HS256 JWT in HTTP-only cookies
- **Maps & Charts**: Leaflet + OpenStreetMap, Recharts
- **Validation & Testing**: Zod, Vitest

---

## Architecture

```text
src/
├── app/
│   ├── api/
│   │   ├── auth/            # register, login, logout, me (profile)
│   │   ├── demo/            # 1-click Rajasthan Demo launcher & reset
│   │   ├── trips/           # CRUD, join, close, members, stops, segments, expenses, settlements, export
│   │   └── uploads/         # Validated receipt image upload
│   ├── dashboard/           # User trip portfolio
│   ├── demo/                # Evaluator Rajasthan demo launcher
│   ├── join/                # Join trip by code or shareable link
│   ├── login/ & register/   # Authentication pages
│   ├── profile/             # User profile editor
│   └── trips/
│       ├── new/             # Create trip page
│       └── [tripId]/        # Full collaborative trip workspace (Overview, Route, Expenses, Balances, Members, Analytics)
├── components/              # Reusable UI primitives & trip workspace modules
├── lib/
│   ├── auth.ts              # Session cookies & server-side RBAC (requireTripAccess)
│   ├── prisma.ts            # PrismaClient (PostgreSQL or local PGlite adapter)
│   ├── finance/engine.ts    # Deterministic minor-unit split, eligibility, & debt simplification
│   ├── trips/               # Route segment reconciliation, concurrency control, & hydrated trip queries
│   └── demo/                # Rajasthan Day 1-6 deterministic seed
└── prisma/
    ├── schema.prisma        # Normalized 10-model PostgreSQL schema
    └── migrations/          # Initial SQL migration (0001_init)
```

---

## Late-Joiner, Calculation, and Debt Simplification Logic

### 1. Late-Joiner & Early-Leaver Eligibility
Implemented in `checkMemberEligibility()` and `validateAndComputeExpenseShares()` (`src/lib/finance/engine.ts`):
- Every `TripMember` stores `joinedAt` and optional `leftAt`.
- When adding or editing an expense dated `expenseDate`:
  - **Late joiner** (`member.joinedAt > expenseDate`): Excluded by default. Non-admin users cannot override this rule. A **Trip Admin** can explicitly include them (`explicitInclude: true`), e.g. for shared pre-booked hotels/tickets.
  - **Early leaver** (`member.leftAt != null && expenseDate > member.leftAt`): Excluded from expenses after departure unless explicitly overridden by a Trip Admin.

### 2. Deterministic Minor-Unit Calculations & Rounding
- All monetary values are stored and computed as **integer minor units** (`amountMinor`, e.g., `₹100.00 = 10000 paise`).
- **Equal Split**: Uses `base = Math.floor(amountMinor / n)` and distributes `remainder = amountMinor % n` (+1 minor unit across the first `remainder` sorted participants). Thus `₹100` across 3 people yields `3334 + 3333 + 3333 = 10000` paise — zero rounding drift.
- **Exact Split**: Validates every participant share is a non-negative integer and `sum(shares) === amountMinor`.
- **Payer Self-Share**: Net balance is `totalPaidMinor - totalConsumedMinor`, so the payer's own share reduces their credit rather than creating a self-debt.

### 3. Smart Debt Simplification (`simplifyDebts`)
1. Compute each member's `netBalanceMinor = totalPaidMinor - totalConsumedMinor`.
2. Separate creditors (`net > 0`) and debtors (`net < 0`), ignoring settled (`0`) members. Circular debts (`A → B → C → A`) cancel to `0` automatically.
3. **Pass 1 (Exact Match)**: Match any debtor and creditor with identical remaining amounts directly to prevent unnecessary splits.
4. **Pass 2 (Greedy Matching)**: Repeatedly match the largest remaining debtor with the largest remaining creditor for `min(debt, credit)`. Guarantees settlement of all balances in at most `N - 1` transactions.

---

## Local Setup Instructions

1. **Install dependencies**:
   ```bash
   pnpm install
   ```
2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   By default, `.env.example` sets `DATABASE_URL="pglite://.pglite-data"` which runs an embedded PostgreSQL engine locally with zero external DB setup. To connect to an external PostgreSQL instance (Supabase, Neon, or local Postgres), set `DATABASE_URL="postgresql://..."` and run `npx prisma migrate deploy`.
3. **Generate Prisma Client**:
   ```bash
   npx prisma generate
   ```
4. **Run the automated test suite** (all 12 critical financial, route, & concurrency test cases):
   ```bash
   pnpm test
   ```
5. **Start the development server**:
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and click **Try Rajasthan Live Demo** (or visit `/demo`).

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://...`) for production, or `pglite://.pglite-data` for zero-setup local embedded Postgres. |
| `AUTH_SECRET` | Yes | Random secret (min 32 chars) used to sign HTTP-only JWT session cookies. |
| `NEXT_PUBLIC_APP_URL` | Optional | Public deployment URL used for invite links (e.g., `https://tripsplit.vercel.app`). |

---

## Production Deployment (Vercel + Supabase / Neon PostgreSQL)

1. Provision a free PostgreSQL database on **Supabase** or **Neon**.
2. Push this repository to GitHub (`.env` is gitignored; `.env.example` and `prisma/migrations` are included).
3. Import the project in **Vercel**, set `DATABASE_URL`, `AUTH_SECRET`, and `NEXT_PUBLIC_APP_URL` in Project Environment Variables.
4. Run migrations against your production database:
   ```bash
   DATABASE_URL="your-postgres-connection-string" npx prisma migrate deploy
   ```
5. Vercel runs `pnpm build` (`prisma generate && next build --webpack`) automatically.
6. After deployment, visit `/demo` on your live URL to verify the Rajasthan Demo Trip end-to-end.

---

## Automated Tests

Run `pnpm test` to execute `tests/finance-engine.test.ts` and `tests/route-concurrency.test.ts`:
- Equal split among 3 participants
- Exact split validation (mismatch rejection & exact match acceptance)
- Payer included in split without self-debt
- Late joiner excluded from earlier expenses by default
- Admin explicit override to include a late joiner
- Early leaver excluded from post-departure expenses
- Partial subset expense sharing
- Non-divisible rounding preservation (`₹100 / 3`)
- Circular debt cancellation (`A → B → C → A`)
- Multiple creditors/debtors minimal transfer simplification
- Mid-route stop insertion & automatic segment reconciliation (PostgreSQL integration)
- Concurrent trip updates returning `409 VERSION_CONFLICT` (PostgreSQL integration)
