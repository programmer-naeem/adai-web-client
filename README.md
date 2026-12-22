# আদায় — web client

Bangla-first web app for a shop's customer dues (বাকি), payments, collections, and reminders. It runs entirely on mock data until the ASP.NET API is connected.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3000. Bangla is the default. English is at `/en`.

Demo password for every account: `aadai123`. Demo OTP: `123456`.

| Role | Phone |
| --- | --- |
| Owner (হাজী আব্দুর রহিম) | 01711345678 |
| Manager | 01812456789 |
| Collector | 01913567890 |
| Super admin | 01611223344 |

The owner also belongs to a second shop, রহিম ইলেকট্রনিক্স, and can switch from the sidebar.

## Scripts

- `npm run dev` — local app
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — Vitest
- `npm run test:e2e` — Playwright (the ৳5,000 / ৳3,000 / ৳2,000 ledger flow)
- `npm run build` — production build

## Environment

Copy `.env.example`.

| Variable | Meaning |
| --- | --- |
| `NEXT_PUBLIC_API_MODE` | `mock` (default) or `real` |
| `NEXT_PUBLIC_API_BASE_URL` | API origin. Local default `https://localhost:57679/api/v1` |

`getApi()` is the only switch. Screens never call `fetch` for shop data. In `real` mode the same TypeScript client posts to the REST paths in the plan. Login stores the access token in memory. The refresh token is an httpOnly cookie set by `/api/auth/session` and exchanged at `/api/auth/refresh`. Mock mode keeps a copy of the refresh token in `localStorage` so a demo survives reload; that copy is not used in real mode.

## Run against the real backend

Mock mode stays the default. Real mode uses the same screens and `getApi()`, with DTO mapping inside `src/lib/api`.

The API is [adai-backend](https://github.com/programmer-naeem/adai-backend). From that repo, on `main`:

```bash
docker compose up -d
dotnet dev-certs https --trust
ASPNETCORE_ENVIRONMENT=Development dotnet run --project src/Aadai.Web
```

`dotnet run` listens on `https://localhost:57679` (Scalar at `/scalar`). The first run applies EF Core migrations. Trust the dev certificate before the browser calls the API. `curl` can use `-k`. A browser `fetch` to an untrusted cert fails, and the screens stay on the loading or error text.

In another terminal, still in the backend repo, load the demo shop:

```bash
ASPNETCORE_ENVIRONMENT=Development dotnet run --project src/Aadai.Web -- seed-demo
```

That inserts Demo Traders (`018f0000-0000-7000-8000-000000000201`), 200 Bangla-named customers, and 20 suppliers. It does not insert a user, so those rows are not visible after a normal signup. Signup creates a new shop. Repeat `seed-demo` does not insert a second copy.

Then, in this repo:

```bash
cp .env.example .env.local
```

Set:

```bash
NEXT_PUBLIC_API_MODE=real
NEXT_PUBLIC_API_BASE_URL=https://localhost:57679/api/v1
```

Restart `npm run dev` so the public env vars are picked up. Open http://localhost:3000.

### Demo login

There is no seeded password. Create the account in the app:

1. Sign up with any Bangladeshi mobile (`01…`, `8801…`, or `+8801…`).
2. Read the 6-digit code in the `dotnet run` console. Development logs it from the fake SMS gateway. Other environments do not.
3. Set a password of 8–100 characters.
4. The shop step calls `POST /tenants`, then `POST /auth/switch-tenant`. You land on the dashboard of that new shop.

Password login uses the same number. OTP login uses purpose `login`. A user with no shop yet sees the create-shop form, which does the same `POST /tenants` and switch. The business switcher calls switch-tenant again and reloads.

The access token stays in memory. The refresh token is an httpOnly, Secure, SameSite=Lax cookie on `/api/auth`, rotated by `POST /api/auth/refresh`. A 401 refreshes once, then sends you to login.

Customer, tenant, and wallet money on the wire is a decimal string (`"1500.00"`). Credit sales, payments, ledger rows, the dashboard summary, and collections (collect today, overdue, aging, promises) use integer paisa (`150000` = ৳1,500.00). A decimal string is still accepted on read. The collections contract is `docs/api/collections.md` in the backend repo.

### CORS the API still needs

This client calls `https://localhost:57679` from `http://localhost:3000`. The backend allows `http://localhost:3000` in Development (`Cors:AllowedOrigins`). Another origin needs:

- Origin: `http://localhost:3000`
- Methods: `GET, POST, PUT, PATCH, DELETE, OPTIONS`
- Headers: `Authorization, Content-Type, If-Match, Idempotency-Key`
- Exposed headers: `ETag` (customer edit sends it back as `If-Match`)

The BFF routes (`/api/auth/session`, `/api/auth/refresh`, `/api/auth/logout`) are same-origin and do not need that header. Anonymous statement reads (`GET /public/statements/{token}`) do, when the statement page loads in the browser.

## Folder structure

- `src/app/[locale]` — routes (login, dashboard, customers, suppliers, collections, reminders, reports, settings, public statement `/s/[token]`)
- `src/features` — screens
- `src/lib/api` — DTOs, `ApiClient`, mock engine, real HTTP client
- `src/proxy.ts` — locale routing and the session cookie gate
- `messages` — Bangla and English
- `docs/plan.md`, `docs/checklist.md` — product plan and the feature checklist

## Stack

Next.js App Router, TypeScript strict, Tailwind CSS, TanStack Query, TanStack Table, React Hook Form, Zod, next-intl, Recharts, Lucide, Vitest, Playwright. Icons are Lucide rather than Material Symbols. Amounts are integer paisa in the mock, not `decimal.js`.
