# NACHIZZZ — Online Ordering & Order Management System

**Team IWAS TROOPERS — _Four Minds. One Mission._**
Universiti Sains Islam Malaysia (USIM) · Computer Science (Information Security and Assurance)

> **BIG CRUNCH. BIGGER CRAVINGS.**

NACHIZZZ is a web-based ordering and order management system for a small
student-run nachos business, built as our hackathon submission. It replaces
word-of-mouth promotion and manual order tracking with a centralised customer
ordering page and a secure seller dashboard.

- **Current branch:** `feature/final-integration`
- **Status:** MVP complete · Crunch Pass implemented · Supabase SDK security
  hardening committed · Netlify configuration prepared · **production
  deployment not yet complete** (the Netlify site currently shows a temporary
  "Coming Soon" page)

---

## 1. Project Overview

NACHIZZZ consists of two web pages served as static files:

| Page | URL | Audience |
| --- | --- | --- |
| Customer ordering page | `/` (`public/index.html`) | Customers |
| Seller dashboard | `/seller.html` (`public/seller.html`) | Approved sellers only |

Customers browse the live menu, build an order and receive a unique order
reference (plus a short **Crunch Pass** code) to quote at pickup. The seller
logs in with an approved account, sees incoming orders in a table and moves
each order through a controlled status workflow.

There is no build step and no server-side application code. The front end is
plain HTML, CSS and JavaScript modules, and all data operations go through
Supabase (PostgreSQL with Row Level Security) using an RPC-first design —
the browser never writes to tables directly.

## 2. Real-World Problem Statement

The current NACHIZZZ business relies on **word-of-mouth promotion and manual
order management**. In practice this causes:

- **Missed or forgotten orders** — orders taken informally (chat messages,
  verbal promises) are easy to lose track of.
- **No single source of truth** — the seller juggles messages from multiple
  channels with no consolidated view of what was ordered, by whom and when.
- **No reliable order confirmation** — customers have no proof of purchase
  or reference number to quote at pickup.
- **No order status visibility** — customers cannot tell whether their order
  is pending, being prepared or ready.

## 3. Proposed Solution

A single centralised web platform that:

1. Gives the business a **shareable link** for promotion, replacing
   word-of-mouth ordering.
2. Presents a **live menu** (loaded from the database, so sold-out items can
   be withdrawn centrally).
3. Issues every customer a **unique order reference and Crunch Pass code**
   as proof of order, kept on their device for pickup.
4. Protects orders against **accidental duplicates** through idempotent,
   request-ID-based submission.
5. Gives the seller a **dashboard** to view all orders, page through history
   and move orders through a validated status workflow
   (`pending → preparing → ready → completed`, with cancellation rules).

## 4. Target Users

| User | Description |
| --- | --- |
| **Customers** | Students and campus buyers who want to order nachos quickly and get a verifiable reference for pickup. No account needed. |
| **Sellers** | The student business operators who need to see, track and manage every incoming order from one screen. Only allowlisted accounts can access the dashboard. |

## 5. Implemented Customer Features

The following features are implemented in the current repository:

- **Live menu** — available flavours and prices are loaded from the
  `products` table; the form is disabled while the menu is empty or loading,
  and a reload button appears if the menu fails to load.
- **Order form** — flavour selection, customer name (1–40 characters,
  trimmed) and quantity (1–10 packs), with an estimated total that updates
  as the customer types.
- **Dynamic order summary** — flavour, unit price, quantity and estimated
  total, built from live Supabase product data.
- **Server-verified pricing** — the final price is always calculated by the
  database from the current menu price; the browser only shows an estimate.
- **Order reference** — after a successful submission the customer receives
  a UUID reference, persisted in `localStorage` so it survives page reloads.
- **Crunch Pass** — a short, easy-to-say code (e.g. `NZ-XXXXXXXX`) derived
  from the validated order reference, shown alongside the full reference and
  copyable with one click. It is a convenience code for pickup, **not** a
  credential.
- **Copy buttons** — copy the full reference or the Crunch Pass to the
  clipboard, with an accessible success/failure message.
- **Duplicate order prevention** — every submission carries a
  `request_id` (UUID); retrying the same request returns the original
  reference instead of creating a second order.
- **Pending-order recovery** — an unconfirmed order attempt is saved in
  `sessionStorage` and safely replayed after a reload. If the saved attempt
  is corrupt or unreadable, new orders are held until the customer confirms
  with the seller (a persistent reminder is kept in `localStorage`).
- **Storage reliability handling** — the order is only sent when the
  browser backup can be written; once the database confirms the order, later
  UI/storage failures cannot misreport a recorded order as failed.
- **Accessibility** — status messages use `aria-live` regions; data is
  rendered with `textContent`, not `innerHTML`.

## 6. Implemented Seller Features

The following features are implemented in the current repository:

- **Authentication gate** — the dashboard is hidden until an approved seller
  logs in with email and password (Supabase Authentication).
- **Seller allowlist** — login alone is not enough: the account's UUID must
  exist in the `seller_accounts` table, enforced both by the dashboard and
  by database policies.
- **Orders table** — order reference, time (Asia/Kuala_Lumpur), customer
  alias, flavour, quantity, total (MYR) and a colour-coded status pill per
  row, loaded from live data (no fake rows in the HTML).
- **Order status workflow** — validated transitions:
  `pending → preparing → ready → completed`; `pending`, `preparing` and
  `ready` can be `cancelled`; `completed` and `cancelled` are final.
  Cancellation asks for confirmation first.
- **Optimistic-concurrency safety** — status updates send the expected
  current status; the database rejects stale updates (`stale_status`), and
  the table is re-read after any error or status change.
- **Pagination** — 20 orders per page with previous/next controls and a page
  label.
- **Refresh and sign-out** — manual reload of the orders table, and a proper
  sign-out that ends the session and returns to the login screen.
- **Session handling** — sessions are kept in memory only
  (`persistSession: false`); a page refresh requires logging in again.
- **Responsive design** — sticky sidebar on wide screens, top bar on small
  screens, horizontally scrollable table on phones.

## 7. Technology Stack

| Layer | Technology |
| --- | --- |
| Front end | Plain HTML5, CSS3, ES modules (vanilla JavaScript — no framework) |
| Backend / database | Supabase (PostgreSQL) with Row Level Security |
| Authentication | Supabase Auth (email + password) |
| Data access | `@supabase/supabase-js` **v2.89.0**, pinned and loaded via jsDelivr with Subresource Integrity |
| Server-side logic | PostgreSQL RPC functions (`place_order`, `set_order_status`) |
| Hosting | Netlify (static publishing of `public/`, no build command) |
| Local development | Python built-in HTTP server (`py -m http.server`) |
| Version control | Git & GitHub, feature-branch workflow |

## 8. System Architecture

```mermaid
flowchart TB
    subgraph Browser["Customer Browser (public/index.html)"]
        CF[Order form + order summary]
        CJ[customer.js]
        CS[(sessionStorage / localStorage:
            pending attempt, order reference,
            review reminder)]
    end

    subgraph SellerBrowser["Seller Browser (public/seller.html)"]
        SF[Login form]
        SJ[seller.js]
        SD[Orders dashboard]
    end

    SDK[supabase.js — shared client factory
        (staging / production host switch)]

    subgraph Supabase["Supabase Project"]
        AUTH[Auth (email + password)]
        RLS[Row Level Security policies]
        RPC[RPC functions
            place_order / set_order_status
            SECURITY DEFINER]
        DB[(PostgreSQL tables:
            products, orders, seller_accounts)]
    end

    CF --> CJ
    CJ --> SDK
    SF --> SJ
    SD --> SJ
    SJ --> SDK
    SDK -->|select products (anon)| RLS
    SDK -->|auth: signInWithPassword / signOut| AUTH
    SDK -->|select orders / seller_accounts (authenticated)| RLS
    SDK -->|rpc: place_order (anon)| RPC
    SDK -->|rpc: set_order_status (authenticated)| RPC
    RPC --> DB
    RLS --> DB
    AUTH -->|auth.uid()| RLS
    CJ <--> CS
```

Key architecture decisions:

- **No direct table writes from the browser.** All inserts and updates
  happen inside database functions; the browser has no `INSERT`/`UPDATE`
  grants on any table.
- **Static-first.** Both pages are static files; Netlify publishes `public/`
  with no build step, so there is no server code to patch or keep running.
- **Environment separation.** `supabase.js` picks the staging or production
  project based on the current hostname; the two must be different projects.

## 9. Security Implementation

> **Disclaimer:** the controls below are the measures actually present in
> this repository. This is a student hackathon project; the system is **not**
> "completely secure", has not undergone a formal security audit, and
> extended failure testing (see Section 12) was deferred.

### Implemented controls

| Control | Where |
| --- | --- |
| **Supabase Authentication** | Seller login via `auth.signInWithPassword`; session kept in memory only (`persistSession: false`); automatic token refresh for the seller client only. |
| **Row Level Security** | Enabled on all three tables. `orders` and seller-only `products` rows are readable only by allowlisted sellers (`seller_accounts`); the public menu policy exposes only available products; `seller_accounts` rows are only readable by their own owner. |
| **Least-privilege grants** | All default grants are revoked first; browser roles get `SELECT` only — no table `INSERT`/`UPDATE`/`DELETE` rights. |
| **RPC-based order submission** | `place_order` (SECURITY DEFINER, locked `search_path`) is the only path that creates orders; it validates input, checks product availability and reads the authoritative price server-side. |
| **RPC-based status changes** | `set_order_status` verifies seller membership server-side, validates the state machine and rejects stale updates. |
| **Duplicate order prevention** | A per-request advisory lock plus a `UNIQUE` constraint on `orders.request_id`; identical retries return the original reference, mismatched retries raise `request_conflict`. |
| **Idempotency via request ID** | Every submission carries a client-generated UUID `p_request_id` used as the idempotency key. |
| **Storage reliability improvements** | A pending attempt is persisted in `sessionStorage` (sanitised to the four RPC fields before replay); if the backup cannot be written the order is not sent; once the database confirms the order, follow-up UI/storage failures cannot misreport it as failed; unresolvable storage states block new orders until the customer confirms with the seller. |
| **Supabase SDK version pinning** | `@supabase/supabase-js` is pinned to exactly **2.89.0** on both pages. |
| **Subresource Integrity (SRI)** | The SDK `<script>` tags carry an `integrity` hash (sha384) and `crossorigin="anonymous"`, so a modified CDN build will not execute. |
| **Netlify security headers** | `netlify.toml` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and a restrictive `Permissions-Policy`. |
| **Staging/production separation** | Configuration validation in `supabase.js` refuses to run when the production host is not configured, or when staging and production point at the same project; staging shows a visible "test mode" notice. |
| **XSS-avoidant rendering** | All user-derived text is rendered with `textContent`; saved order attempts are sanitised to the four RPC fields before being replayed. |
| **Secrets hygiene** | Only publishable (public) keys are used in the browser; `.env` patterns are git-ignored. |

### Planned controls (not yet implemented)

- Formal security review / audit of the schema and RPC functions.
- Rate limiting on order submission.
- Password reset flow and stronger password policy for seller accounts.
- Monitoring and alerting on Supabase logs.

## 10. Project Directory Structure

```
nachizzz/
├── public/                  # Everything published by Netlify
│   ├── index.html           # Customer ordering page (Arfa)
│   ├── seller.html          # Seller dashboard page (Pah)
│   ├── css/
│   │   ├── common.css       # Shared styles, loaded first
│   │   ├── customer.css     # Customer page styles (Arfa)
│   │   └── seller.css       # Seller dashboard styles (Pah)
│   ├── js/
│   │   ├── supabase.js      # Supabase client factory, staging/production switch (Wan)
│   │   ├── customer.js      # Customer ordering logic (Ihsan)
│   │   └── seller.js        # Seller dashboard logic (Wan)
│   └── assets/              # Images (logo, product photos, backgrounds)
├── supabase/
│   └── schema.sql           # Tables, policies, RPC functions (run once on a new Supabase project)
├── docs/
│   └── testing.md           # Manual test log and seller UI checklist (Pah)
├── netlify.toml             # Netlify publishing directory + security headers
├── CONTRACT.md              # Team development contract (IDs, rules, responsibilities)
├── README.md                # This file
└── .gitignore               # Ignores .env*, *.local, node_modules, OS junk
```

## 11. Local Installation and Setup (Windows)

**Prerequisites:** Git, [Python 3](https://www.python.org/downloads/)
(registered as `py`), a modern browser, and internet access (the Supabase SDK
is loaded from a CDN).

1. **Clone the repository** and open the root folder in VS Code.

2. **Set up a Supabase staging project.** One team member (backend owner)
   creates a new project at <https://supabase.com>, then runs the whole of
   `supabase/schema.sql` once in the SQL Editor. In
   **Authentication → Providers**, enable Email Auth; in **Authentication →
   Sign Up / Users**, disable open sign-up so only invited accounts exist.

3. **Create a seller test account.** In **Authentication → Users**, add a
   user with email and password. Then in the SQL Editor, insert that user's
   UUID into `public.seller_accounts` (see `schema.sql` and CONTRACT.md):

   ```sql
   insert into public.seller_accounts (user_id)
   values ('<auth-user-uuid-here>');
   ```

4. **Configure the client.** In `public/js/supabase.js`, fill in `staging.url`
   and `staging.key` with the project's **Project URL** and **publishable
   key** from **Settings → API**. (Production values are filled separately —
   see below.)

5. **Serve the site locally.** From the repository root:

   ```bat
   py -m http.server 5500 --directory public --bind 127.0.0.1
   ```

   (If `py` is not available, try `python`.)

6. **Open the pages.**
   - Customer page: <http://localhost:5500/>
   - Seller dashboard: <http://localhost:5500/seller.html>

   An internet connection is required for the Supabase SDK and the database.
   Press `Ctrl+C` to stop the server.

7. **Record test results.** After testing, fill in one row per attempt in
   `docs/testing.md` (use invented aliases; never copy real customer data
   into the repository).

**Going live (production):** the backend owner fills in `production.url`,
`production.key` and the exact production hostname in `productionHosts` in
`public/js/supabase.js`, using a **separate** Supabase production project.
The Auth **Site URL** must be set to the production host, and authentication
should be re-tested after any domain change. Never commit passwords, tokens
or customer data.

## 12. Testing and Validation Status

> **Do not treat the following as a formal QA certificate.** Testing was
> manual and recorded by the team in `docs/testing.md`.

**Validated (by manual testing):**

- Normal end-to-end ordering: menu loads, order submits, reference and
  Crunch Pass display, seller sees the order and can advance its status.
- Crunch Pass behaviour (derivation from a validated reference, display,
  copy).
- Duplicate submission: retrying the same request returns the original
  reference instead of a second order.

**Deferred / not fully tested:**

- **Extended storage failure testing** — unusual browser conditions such as
  storage being full, blocked or corrupted in various sequences were
  handled in code but exhaustive scenario testing was deferred, so
  `docs/testing.md` should be completed before relying on those paths in
  production.
- The seller UI checklist in `docs/testing.md` (S1–S20) is a template for
  the team to tick off; not all items have been recorded as passed yet.

**Team-owned information (TODO):**

- Formal test-log entries (dates, commits, results) in `docs/testing.md`
  are maintained separately by the team and are intentionally not pasted
  into this README.

## 13. Team Members and Responsibilities

| Member | Role | Responsibilities |
| --- | --- | --- |
| **Ihsan** | Technical Lead | Customer ordering logic, system integration, GitHub management and deployment |
| **Wan** | Backend Developer | Supabase, database and authentication, RPC functions and security |
| **Arfa** | Customer Interface | Customer page design, branding and visual design |
| **Syarifah (Pah)** | Seller Interface | Seller dashboard design, testing and documentation |

The working agreement between members (page ownership, element ID contracts,
database rules) is documented in `CONTRACT.md`.

## 14. Development Workflow and Git Strategy

- **Feature branches:** each area of work is developed on its own branch
  (for example `feature/customer-ui`, `feature/seller-ui`), keeping the
  main branch stable.
- **Final-integration flow:** for the hackathon submission, work was merged
  onto integration branches (for example `feature/final-customer`,
  `feature/final-seller`) and then brought together on the current
  submission branch, **`feature/final-integration`**.
- **Integration testing branches** (for example `test/customer-integration`)
  were used to verify merged work before integration.
- **A backup branch (`backup/stable-mvp`)** preserves the last known-good
  MVP state before larger changes.
- **Small, single-purpose commits**, for example: "Implement Crunch Pass and
  enhance customer order experience", "Improve customer storage reliability
  and duplicate order prevention", "Pin Supabase SDK to 2.89.0 with SRI
  protection", "Configure Netlify deployment and security headers".
- **File ownership contract** (`CONTRACT.md`): each file has one owner;
  changes to shared contracts are agreed before merging.

## 15. How ILMUcode Assisted Our Development

ILMUcode (our AI coding assistant) supported the team throughout the
project:

- **Code review and implementation help** — reviewing and refining the
  customer order flow (recovery, reference display, Crunch Pass) and seller
  logic.
- **Security guidance** — advising on RPC-based submission, idempotency and
  request-ID design, storage reliability handling, SDK version pinning with
  Subresource Integrity, and security headers.
- **Debugging** — investigating integration issues such as order
  confirmation visibility and stale order state on the customer page.
- **Documentation** — this README was written with ILMUcode's help,
  including verification of what is actually implemented in the repository.

> _TODO (team): expand this section with specific examples of how each
> member used ILMUcode during development, if desired._

## 16. Deployment Information

- **Platform:** Netlify, publishing the `public/` directory directly from
  the repository, with no build command (`netlify.toml`).
- **Security headers:** applied to all routes via `netlify.toml`.
- **Current status:**

  - [x] `netlify.toml` prepared and committed.
  - [ ] Production Supabase project configured (`production.url`,
        `production.key`, `productionHosts` in `public/js/supabase.js`).
  - [ ] Auth Site URL set to the production host.
  - [ ] Production deployment verified end-to-end.

  **The production deployment is not yet complete.** The Netlify hosting
  currently displays a temporary **"Coming Soon"** page.

- **Production URL:** _TODO — add the final Netlify URL after production
  deployment is complete._

## 17. Demo Video

> _TODO — the team has not produced a demo video link yet. Insert the final
> URL here (e.g. YouTube) after the production deployment is complete._
>
> Suggested outline for the video: problem statement → customer ordering
> flow (menu → order → reference + Crunch Pass) → seller dashboard (login,
> orders table, status workflow) → security highlights.

## 18. Real-World Usage and Validation

> **No real user feedback or customer statistics are claimed in this
> README.** Pilot evidence and sensitive records are kept by the team
> outside the repository.
>
> _TODO (team, after launch): record pilot feedback, order counts and
> validation notes here — using anonymised data only._
>
> - Pilot period: _TODO (dates)_
> - Feedback summary: _TODO_
> - Issues found and fixed: _TODO_

## 19. Planned Improvements

- **Contract V2 features** (being finalised by the backend owner) —
  including customer contact number and COD pickup location on orders.
  _These must not be described as completed until verified in the
  repository._
- Completion of production deployment (production Supabase project, final
  domain, Auth Site URL).
- Complete the deferred extended storage failure testing and fill in
  `docs/testing.md`.
- Product photos for every menu item (after seller permission) with photo
  credits recorded.
- Additional seller analytics (the `seller-summary.js` hook already exists
  as a commented-out placeholder in `seller.html`).
- Rate limiting on order submission and a formal security review.

## 20. Acknowledgements and Third-Party Dependencies

- **Supabase** — backend, database, authentication and the
  `@supabase/supabase-js` SDK **v2.89.0** (MIT licence), loaded from
  jsDelivr. <https://github.com/supabase/supabase-js>
- **Netlify** — static hosting.
- **jsDelivr** — CDN serving the pinned Supabase SDK.
- **ILMUcode** — AI coding assistance during development.
- Our lecturer and hackathon organisers at USIM for the opportunity.
- Product photography: _TODO — record photo credits here after seller
  permission is obtained._

---

_Last updated: 2026-12-07 · Branch: `feature/final-integration` ·
Maintained by IWAS TROOPERS (documentation owner: Pah)._
