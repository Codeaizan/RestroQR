# restroQR

Restaurant service for a single client deployment. The Stitch export remains in `stitch_restaurant_counter_floor_plan/`. The Next.js routes use its layouts, color system, and menu photography.

## Local demo

Run `npm install`, then `npm run dev`. Open the printed URL, choose **Staff sign-in**, and pick a demo role. Role selection is available only on the development server without a configured database. In a second browser profile or private window, open a guest table menu. Start with Table 12, open a visit as Counter or Waiter, then enter the visit code from the guest menu. The demo saves transactions in the ignored `.restroqr/` directory.

To see an order through checkout, place it, mark its prepared dishes Ready in Kitchen, record pickup as Served in Waiter, then finalize the bill. For local testing, record a verified cash payment at Counter and close the visit. Card and UPI evidence are operator-verified. Only use real merchant settings at a site where those flows are being tested.

## PostgreSQL and staff authentication

1. Run `docker compose up -d postgres` or use an existing PostgreSQL instance.
2. Copy `.env.example` to `.env.local`. Set the database URL, a strong Better Auth secret, the app's public origin, and `RESTRO_MANAGER_USERNAME` and `RESTRO_MANAGER_PASSWORD`. Choose a unique initial password of at least 12 characters. Use a unique database and secret per restaurant.
3. Run `npm run db:push`, then `npm run db:bootstrap`.
4. Run `npm run build` and `npm start` behind HTTPS.
5. Sign in at `/staff/sign-in` with the configured Counter manager username and password. Go to **Settings → Staff → Add staff member** and set each staff member's display name, username, initial password, and role. Manager access is optional for Counter accounts. Guests continue to join using table codes.
6. Configure the merchant UPI ID and test the actual payment app and merchant QR before service. Print table QR codes from the floor-plan editor. The configured app URL is embedded in the printed codes.

For an existing installation, run `npm run db:push` to add the username field. Existing email sign-ins still work. To attach a username to the original manager account, keep its existing `RESTRO_MANAGER_EMAIL` value while setting `RESTRO_MANAGER_USERNAME` and running `npm run db:bootstrap`. Bootstrap does not reset the password of an existing account.

## Checks

- `npm test` exercises the service rules, including seat allocation, duplicate order submissions, stock, pending UPI, replacement payments, and late credits.
- `npm run typecheck` checks TypeScript.
- `npm run build` verifies the production bundle.
- `npm run test:browser` runs the seating-to-receipt workflow in Chrome using an isolated demo file. Set `RESTROQR_BROWSER=msedge` to use Edge instead.

The data store uses a PostgreSQL transaction and row lock for each restaurant service mutation. The local file store is for development only. Production payment confirmation and refunds are recorded after staff check or process them with the merchant, terminal, or cash drawer.
