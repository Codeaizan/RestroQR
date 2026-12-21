# restroQR

Restaurant service for a single client deployment. The Next.js app uses the Stitch layouts and assets in `stitch_restaurant_counter_floor_plan/`.

## Local demo

Run `npm install` and `npm run dev`. Choose **Staff sign-in**, pick a demo role, then open Table 12 as Counter or Waiter. In a separate browser profile, open the guest menu and enter the code shown to staff. The demo runs only in development without a Supabase secret key and saves its data in `.restroqr/`.

## Set up a restaurant with Supabase

1. Apply the files in `supabase/migrations/` in order through the Supabase CLI. This creates an empty store for a new restaurant. For an existing installation, the relational migration moves current records into their own tables, verifies the complete copy, and keeps an archived snapshot. Set up a separate Supabase project for each client deployment.
2. In Supabase Auth, keep the Email provider enabled for password sign-in and disable public sign-ups. The app provisions the first Counter manager through the setup command and subsequent staff through the manager workspace.
3. Set the variables from `.env.example` in your ignored `.env.local`. Use the project's publishable key and server-only secret key from **Settings → API Keys**. Set `APP_URL` to the public app origin used for printed QR codes.
4. Choose the first manager's username and password locally and run `npm run db:bootstrap`. Once the account is created, remove `RESTRO_MANAGER_PASSWORD` from the file. Running bootstrap again preserves the existing password.
5. Sign in at `/staff/sign-in`. Go to **Settings → Staff → Add staff member** to assign each employee a username, initial password, and role. Set up the floor plan, publish the menu, and print each table QR. Guests join a visit using the current code provided by staff.
6. Configure the merchant UPI ID and verify the payment flow with the restaurant. Counter staff verify payments and record refunds after checking the merchant account, card terminal, or cash drawer.

Supabase Database stores the floor plan, visits, menus, orders, line items, payments, and staff profiles in separate tables. The app reads a consistent snapshot and saves changes in one transaction. Revision checks make concurrent actions retry against the latest state, and unchanged records stay in place. Server-only database functions handle reads and writes. Supabase Auth verifies staff sessions and the application enforces restaurant roles and guest visit access.

### Deploy to Vercel

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `APP_URL` on the deployment. Leave the manager bootstrap credentials in the local setup environment only. Redeploy after setting the variables, check `/api/service`, then sign in with the Counter manager.

## Checks

- `npm test` checks service and persistence rules.
- `npm run typecheck` checks TypeScript.
- `npm run build` verifies the production bundle.
- `npm run test:browser` exercises seating through receipt in Chrome with isolated demo data. Set `RESTROQR_BROWSER=msedge` to use Edge.
