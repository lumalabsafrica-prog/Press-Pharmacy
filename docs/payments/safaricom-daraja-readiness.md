# Safaricom Daraja integration — design and readiness

Status: design baseline only; no live credentials or payment calls configured. B2B is deliberately deferred until incorporation and onboarding approval.

## Payment product selection
For a customer paying Press Care for an accepted order, the likely first integration is M-Pesa Express (STK Push). Daraja B2B is a separate business transaction product and must not be confused with customer checkout. Do not activate B2B before incorporation, Safaricom onboarding and approval of the use case.

## Server-only architecture
1. React checkout requests payment initiation from an authenticated Supabase Edge Function.
2. Function fetches the order and verifies ownership, pharmacy acceptance, every medicine checkpoint, exact KES amount and order state.
3. Function obtains/refreshes Daraja OAuth token using server-side secrets.
4. Function creates a unique payment attempt/idempotency key and submits STK Push.
5. Daraja sends asynchronous callback to a public HTTPS Edge Function.
6. Callback handler reconciles request identifiers, amount, receipt and phone against the stored attempt.
7. Order becomes paid only after successful server-side reconciliation. On timeout, query transaction status before retrying.
8. Customer sees status from the database, never a browser success claim.

## Secrets — server-side only
DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET, DARAJA_SHORTCODE, DARAJA_PASSKEY, DARAJA_CALLBACK_URL and DARAJA_ENV (sandbox/production). Store in Supabase Edge Function secrets. Never put them in React, Vite variables, local storage, logs or Git.

## Onboarding gates
- Confirm legal entity and authorised representatives after incorporation.
- Complete Safaricom Daraja application and merchant onboarding.
- Confirm shortcode/till/paybill arrangement and approved API products.
- Configure sandbox credentials and register callback URL.
- Approve reconciliation, refunds, reversals and settlement procedures.
- Switch to production only after sandbox end-to-end tests and explicit release approval.

## Security and reconciliation
- Verify order state and amount server-side; ignore client-supplied totals.
- Use idempotency to prevent duplicate STK pushes and duplicate payment.
- Store CheckoutRequestID and MerchantRequestID as unique provider references.
- Treat callbacks as repeatable and potentially delayed.
- Verify callback values against the stored attempt; never trust arbitrary callback JSON.
- Never mark paid from a success redirect, screenshot or client response.
- Add status-query reconciliation for missing callbacks.
- Restrict callback payload access and redact personal data from logs.

## B2B boundary
B2B is not part of this release. After incorporation, separately confirm Safaricom product eligibility, business documentation, intended disbursement/collection use case, shortcode roles, limits, fees, maker/checker approvals, reconciliation and audit ownership. Do not add a fake B2B button to customer checkout or use B2B as a substitute for STK Push.

## Sandbox acceptance tests
- Accepted order initiates one STK Push for server-calculated total.
- Unaccepted order, failed medicine checkpoint, expired quote or unapproved prescription is rejected before payment.
- Invalid phone, amount mismatch, duplicate idempotency key and unknown order are rejected.
- Valid callback updates one payment attempt and matching order once.
- Duplicate, malformed, delayed or mismatched callbacks cannot mark order paid.
- Timeout triggers status reconciliation, not blind retry.
- Failed/cancelled payment leaves order unpaid and allows controlled retry.
- Receipt is unique and attached to correct order.
- Logs and browser bundles contain no Daraja secrets.

## Not yet complete
No Daraja keys, shortcode, passkey, callback URL, Edge Function or sandbox transaction has been confirmed in this project. This document is not evidence of a working payment integration.
