# Press Care
**Care when it matters.**

A responsive Press Care pharmacy and clinic website built with Vite and React. The seller portal is available at `/seller`.

## Development
```bash
npm install
npm run dev
```

## Production build
```bash
npm run build
npm run preview
```

## Project notes
- `/` is the customer experience; `/seller` is the separate pharmacy team workspace.
- Seller sign-in uses Supabase email links. A signed-in account must be assigned in `pharmacy_members` before it can see pharmacy data.
- `supabase/functions/seller-dashboard` provides pharmacy-scoped reads, stock edits, product creation from the medicine register, and order fulfilment updates. Deploy it with JWT verification enabled before using the seller portal on the hosted site.
- Order confirmation uses the existing `pharmacy-review-order` function, which must also be deployed and enabled.
- Managers can add products from the PPB medicine register, edit prices and catalogue visibility, update store contact details, and manage stock. Staff can update stock and fulfil assigned pharmacy orders.
- No diagnosis or prescribing functionality is implemented.
