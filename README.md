# Work Tracker

Mobile-first time, mileage, and payment tracker. The current private beta is a **fictional, browser-local demo** using sample records for Jordan Lee at Northstar Home Services. It is not connected to payroll, does not track location, and must not be used with real employment data.

## Current beta

- One-tap clock in/out, editable shifts, break entry, and correction history.
- Mileage entry by distance or odometer, quick repeat of a saved trip, and private trip notes.
- Optional wages and mileage payment records.
- Date-range statements with browser-generated printable PDF and CSV export.
- Explicit publish/unpublish control and a limited employer-view preview.
- Light/dark appearance, editable reimbursement rate, local demo reset, and optional salted-hash PIN convenience lock.
- All edits persist in the current browser's local storage. They do not synchronize between devices.

Account sign-in, recovery, synced records, employer invitations, server-enforced employer permissions, and offline synchronization are not enabled in this demo. The Supabase schema starter is in `supabase/schema.sql`; apply and review it, configure Auth and RLS, then connect the production data layer before enabling real accounts.

## Run locally

```sh
npm install
npm run dev
npm run build
npm test
```

## Beta release boundary

Keep the fictional sample data until Supabase authentication, account recovery, row-level security, employer isolation, synchronization, report pagination, and mobile accessibility have been tested. The PIN is a local privacy convenience, never an account credential.
