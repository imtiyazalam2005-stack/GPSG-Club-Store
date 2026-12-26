# Green Pocket Club Store & Inventory

Independent store/POS application for Green Pocket Snooker Zone. Built with React, TypeScript, Vite and Supabase.

## Included
- Owner/staff authentication (Supabase Auth)
- Product catalogue with editable categories, sale prices, units, opening stock and reorder levels
- Stock tracking for both retail items and consumable ingredients
- Stock-in, stock-out, wastage and adjustment register
- Cash, UPI and split payment selection
- Atomic checkout: records sale, snapshots product name/price and deducts stock in one database transaction
- Receipt number and printable receipt
- Expense register (utilities, stock purchase, supplies, maintenance, staff and other)
- Daily sales, expense and net summaries; low-stock alerts

## Important deployment notes
This is a standalone project. Create a **new Supabase project** and a **new GitHub repository**. Do not reuse or change the Supabase projects used by the Table Session Management app or Business at Billiards.

### 1. Create Supabase backend
1. Create a new project in Supabase.
2. Open **SQL Editor → New query**.
3. Paste and run all of `supabase/schema.sql`.
4. In **Authentication → Users**, create the first user with email and password.
5. In SQL Editor, replace the example UUID and name below, then run:
   ```sql
   insert into public.store_profiles (id, full_name, role)
   values ('PASTE_AUTH_USER_UUID_HERE', 'Owner', 'owner');
   ```
   Find the UUID in Authentication → Users. Never put a service-role key in the app.
6. Create staff users in Authentication → Users, then add their profiles:
   ```sql
   insert into public.store_profiles (id, full_name, role)
   values ('STAFF_AUTH_USER_UUID_HERE', 'Staff name', 'staff');
   ```

### 2. Run locally
1. Install Node.js (LTS).
2. Extract this ZIP and open the folder in VS Code.
3. Copy `.env.example` to `.env`.
4. In Supabase **Project Settings → API** (or **Data API**), copy the Project URL and the publishable key (or legacy anon key) into `.env`:
   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   ```
5. In a terminal in this folder run:
   ```bash
   npm install
   npm run dev
   ```
6. Open the local URL shown by Vite.

### 3. Deploy on Vercel
1. Push the extracted project to a new GitHub repository.
2. In Vercel, import that repository.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Add the deployed domain to Supabase Authentication → URL Configuration → Site URL and Redirect URLs.

## Roles and security
- Owner: product creation/catalogue management, stock register, expenses, sales and reports.
- Staff: sign in, make sales and view store records. Product/expense/stock administration is owner-only at database level for product management; stock movements are performed through the controlled RPC. The current first version gives authenticated staff access to the stock movement RPC and expense entry, so apply staff policy restrictions before production if you want staff to be sales-only.
- Only the public/publishable (anon) key belongs in the browser. Never expose the Supabase service-role key.
- RLS is enabled on all application tables.

## Current first-version limitations to review before live use
- Split payment is currently recorded as a single `split` method; amount-wise cash/UPI split allocation is not yet captured.
- Digital receipt is represented by the saved sale record and printable receipt; customer SMS/WhatsApp/email delivery is not integrated.
- Purchase stock movements are recorded in the stock register; they are not automatically duplicated into expenses. Decide whether to record a stock purchase in one place or both to avoid double counting.
- Product editing/deactivation screens, supplier master, barcode scanning, GST invoices, refunds/voids and cash reconciliation are planned enhancements.
- Validate tax/accounting requirements with your accountant before issuing formal tax invoices.


## Owner-only stock updates

For an existing Supabase project, run `supabase/owner_stock_permissions.sql` once in the Supabase SQL Editor. This restricts manual stock movements to the owner account. Staff sales continue to deduct stock automatically through the sale function.

The owner can use **Update existing stock** beside **Add product** on the Products page. Select an existing tracked product, choose whether to add or subtract stock, enter the quantity and save. Stock movements remain in the Stock Register. Stock reductions and corrections require a reason.

The Add Product form is reset when opened, closed, and after a successful save to prevent values from a previous product being carried into the next entry.
