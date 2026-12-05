# Medicine checkout checkpoints

Status: implementation specification for the next checkout release. Scope: customer medicine requests and checkout readiness. Pharmacy partnership/B2B activation remains paused until Luma Labs Africa is incorporated.

## Product boundary
The PPB medicine register is a reference catalogue. A PPB record is not a sellable product, pharmacy stock record, price quote, prescription, or proof that a pharmacy can supply an item. A customer can proceed to payment only when a participating pharmacy confirms the exact product, pack, quantity, price and fulfilment.

## Per-medicine checkpoints
Every cart line has its own state; one successful line cannot clear another.

1. Registry identity: resolve immutable medicine_registry.id and registration number. Show product name, active ingredients, strength, dosage form and pack description. Stop if ambiguous.
2. Regulatory reference: show source snapshot date and registry status as reference, not a live guarantee. Suspended, withdrawn, expired or unknown status requires pharmacist review.
3. Product mapping: require an explicit products.medicine_registry_id mapping. Never infer a saleable SKU from a PPB name or hard-coded demo item.
4. Image integrity: display only an exact-registration image from public_verified_medicine_images; otherwise show a neutral placeholder. Image availability is not a checkout requirement.
5. Prescription gate: inspect products.requires_prescription. If true, require secure prescription submission and pharmacist approval. A browser-only file selection is not submission.
6. Stock confirmation: require pharmacy-confirmed stock and sufficient quantity. Unverified or stale stock cannot pass; record who/what confirmed and when.
7. Price confirmation: require current pharmacy price, pack size, KES currency and quote timestamp. Customer accepts the quote. Never derive price from PPB data.
8. Pharmacy and fulfilment: identify the licensed dispensing pharmacy; confirm active status, delivery/pickup eligibility, address/area and fee.
9. Customer review: show every line's product, strength, pack, quantity, pharmacy, unit price, line total, prescription state, stock timestamp, delivery fee and grand total. Require explicit acceptance.
10. Order creation: create order and immutable line snapshots server-side with an idempotency key. Revalidate stock, price and prescription approval immediately before creation.
11. Payment eligibility: enable payment only after pharmacy acceptance and all checkpoints pass. Before then the action is Send request for pharmacy review, not Pay.
12. Payment reconciliation: mark paid only after verified Daraja callback/status result matches expected merchant, order, amount, currency, phone and checkout request. Browser redirects are never proof of payment.
13. Fulfilment and closure: track preparation, pickup/delivery, completion, cancellation, refund/reversal and audit events.

## Required line-level states
registry_unresolved, registry_review_required, not_listed_by_pharmacy, prescription_required, prescription_review_pending, prescription_rejected, stock_unverified, out_of_stock, price_unavailable, quote_expired, awaiting_customer_acceptance, ready_for_pharmacy_review, pharmacy_rejected, ready_for_payment, payment_pending, paid, fulfilment_in_progress, completed, cancelled, refunded.

Store checkpoint events append-only with actor, timestamp, previous state, new state and minimal reason.

## Blocking rules
- A PPB result alone must never create a purchasable cart line.
- No placeholder price may be charged; browser totals are untrusted.
- Prescription products cannot proceed without professional review.
- Unverified stock or expired quotes block payment.
- Do not silently split an order across pharmacies.
- Prevent duplicate order/payment creation with idempotency keys.
- Never expose another customer's order, prescription or payment data.

## Existing schema and gaps
Existing tables include medicine_registry, products, pharmacies, orders, order_items, payments and order_status_events. Product fields include medicine_registry_id, requires_prescription, stock_status, stock_quantity and price_kes. Order statuses already include pharmacy confirmation and payment states.

Before enabling this workflow, add reviewed migrations for quote timestamps/expiry, stock confirmation metadata, prescription review records, per-line checkpoint events, immutable order-line snapshots and idempotency. Define RLS and least-privilege policies for every exposed table before exposing new fields or endpoints.

## Acceptance tests
- Registry-only medicine with no pharmacy product mapping cannot be ordered.
- Wrong strength, dosage form, pack or registration mapping is blocked.
- Pending/unverified image never blocks a valid order and never appears as verified.
- Prescription product cannot reach payment before pharmacist approval.
- Unverified, out-of-stock or stale stock blocks the line.
- Missing or expired price quote blocks the line.
- Changing browser subtotal/price cannot change server-calculated total.
- A failed line blocks payment and identifies the exact reason.
- Retry with same idempotency key does not create a second order or charge.
- Payment is marked paid only after server-side callback verification.
- Customers read only their own orders; pharmacy staff access only assigned-pharmacy orders.
- Every transition is auditable.

## Release gate
Do not enable live checkout/payment until the medical_device_registry RLS issue is remediated with reviewed policies, order/payment policies are tested, pharmacy licensing and operating responsibilities are confirmed, and the pharmacy owner approves prescription handling.
