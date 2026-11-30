# Press Care product scope: Pharmacy, Clinic & Family Planning

Status: approved product requirements; implementation is staged. This document records the requested scope and the safety, privacy and operational requirements that must be met before each feature is described as live.

## Product principles

- Patient-first, plain-language, discreet and accessible on small screens.
- Sensitive reproductive and medication information is private by default.
- Core saved information should remain usable offline on the user's device, with clear sync status.
- Never present educational content or automated flags as a diagnosis, prescription, or substitute for a pharmacist or clinician.
- Do not claim live stock, prices, reminders, delivery tracking, secure accounts, or clinical integrations until the relevant service is connected and tested.

## 1. Pharmacy features

### 1.1 Personal medication list and schedule
- Patient-managed medication list with medicine name, strength, dosage form, dose, route, timing/frequency, start/end dates, prescribing clinician, and reason for use (optional).
- Allergy and adverse-reaction records, including reaction details and severity where known.
- Clear distinction between patient-entered information and clinician/pharmacist-verified information.
- Schedule view with dose history and the ability to pause or edit a schedule.
- Medication instructions must be confirmed against the prescription/dispensing label; the app must not invent a dose.

### 1.2 Reminders and refill support
- Configurable dose reminders with discreet notification text and quiet hours.
- Refill estimates based on the user's entered supply and prescribed schedule; label estimates as estimates.
- Refill requests and pickup-ready notifications after pharmacy workflow integration.
- Missed-dose handling links to medicine-specific, pharmacist-approved guidance; never recommend doubling a dose by default.
- Notification preferences, opt-out and delivery status.

### 1.3 Medicine safety tools
- Interaction screening against a maintained, licensed and clinically governed drug-information source, including severity, evidence, and review date.
- Allergy and duplicate-therapy warnings where supported by the clinical source.
- Pill identification only through a validated reference service and adequate image/imprint inputs. If confidence is low, return “unable to identify” and direct the patient to a pharmacist.
- Prominent disclaimer: automated checks are screening support, not a clinical decision. Urgent symptoms require urgent medical care.
- Audit trail of source/version and the warnings shown. Do not build a home-grown interaction database or claim definitive pill identification.

### 1.4 Transparent catalogue, pricing and fulfilment
- Product catalogue with generic/brand name, strength, form, pack size, patient-facing description, prescription status, and pharmacist-approved content.
- Price shown before checkout, including applicable fees and any confirmed discounts/coverage; no implied insurance coverage without payer integration.
- Stock state and last-updated time, sourced from pharmacy inventory; distinguish in-stock, low-stock, out-of-stock and availability-to-confirm.
- Order status from request through pharmacist review, payment, preparation, pickup or delivery.
- M-Pesa and card payment support; receipts, refunds and payment reconciliation.
- Never substitute a medicine or promise availability without authorised pharmacy review.

## 2. Family planning features

### 2.1 Method education
- Plain-language, reviewed guides for contraceptive and fertility-awareness methods.
- For each method: how it works, effectiveness with context, correct use, common side effects, warning signs, benefits/limitations, STI protection context, and when to seek clinical advice.
- Clear instructions for missed or late pills, delayed injections, late/expelled devices, and other method-specific situations, based on authoritative, current clinical guidance.
- Emergency contraception information with time-sensitive access guidance and a direct route to a pharmacist/clinician.
- Display source, review date and local clinical reviewer. Content must be reviewed before publication.

### 2.2 Cycle and method tracking
- Optional period and cycle logging, symptoms and fertility signs.
- Method-specific trackers for pill packs, injection dates, implant/IUD insertion and review/removal dates, and other long-acting methods.
- Show uncertainty and avoid presenting cycle predictions as guaranteed ovulation dates or reliable contraception.
- Explain that fertility estimates vary and should not be used as a sole contraceptive method.
- User can correct, export or delete their entries, subject to legal record-retention requirements where applicable.

### 2.3 Follow-ups and access to care
- Opt-in discreet reminders for repeat injections, pill renewals, checkups, device reviews and clinician follow-ups.
- Appointment requests, rescheduling, clinic contact and directions/access information.
- Side-effect support with red-flag escalation and a clear connection to a clinician or pharmacist.
- Emergency contraception access information with no delay caused by app questionnaires.

## 3. Shared non-negotiables

### 3.1 Privacy and security
- Secure authentication and role-based access for patients, pharmacists, clinicians and administrators.
- Least-privilege access, encryption in transit and at rest, secure secrets management, audit logs and tested backups.
- Separate consent for sensitive reproductive-health tracking, reminders, analytics and data sharing.
- Discreet notification defaults: no medicine, diagnosis, contraception or reproductive details on lock screens unless the user explicitly opts in.
- No sensitive health data in analytics, advertising, URLs, crash logs or unnecessary third-party services.
- Clear privacy notice, retention/deletion policy, access/export controls and incident-response process.
- Kenya Data Protection Act and applicable health-sector obligations must be assessed before launch; obtain appropriate legal/privacy review.
- Never store patient health data in plain localStorage. Offline records must use appropriately protected device storage and secure sync.

### 3.2 Offline-first and accessible UX
- Offline access to previously saved medication lists, schedules, selected education content and tracking entries.
- Reminders should be scheduled locally where supported; explain that device permissions, battery settings and operating-system limits can affect delivery.
- Queue edits securely while offline and show pending/synced/conflict states.
- Do not make stock, prices, order status or clinical screening appear current while offline; show last-updated timestamps and require reconnection for live checks.
- Simple mobile-first screens, readable language, large touch targets, accessible contrast, low-bandwidth performance and clear recovery/error states.

## 4. Required service integrations and release gates

| Capability | Required dependency before it can be called live |
|---|---|
| Patient accounts and protected records | Supabase Auth, access-control policies, encryption/key strategy, security review and backup/restore test |
| Medication schedules and discreet reminders | Protected patient profile, notification permissions, scheduling service and tested opt-in/quiet-hours controls |
| Drug interactions and pill identification | Licensed/validated clinical data provider, clinical governance, source/version display and pharmacist review workflow |
| Catalogue, pricing and stock | Pharmacy product/inventory source with reliable update timestamps |
| Orders, pickup and delivery | Pharmacy order-management workflow, fulfilment status and staff permissions |
| M-Pesa and card payments | Payment provider integration, server-side verification, idempotency, reconciliation and refund handling |
| Family planning education | Current authoritative clinical sources, local clinician review and scheduled content review |
| Cycle/method tracking | Protected sensitive-data storage, consent, offline encryption and delete/export flows |
| Appointment and follow-up reminders | Clinic scheduling workflow, staff access controls and discreet notification service |
| Offline access | Encrypted local database, sync queue, conflict handling and device-loss/logout behaviour |

## 5. Suggested delivery sequence

1. **Foundation and safety:** data model, authentication, role permissions, consent, privacy notice, audit trail, backup and security review.
2. **Pharmacy essentials:** catalogue/inventory, price freshness, medication list, allergy records and pharmacist workflows.
3. **Family planning essentials:** reviewed method education, optional tracking, injection/renewal follow-ups and clinician connection.
4. **Reminders and offline:** discreet notifications, protected offline storage, sync and conflict handling.
5. **Clinical safety integrations:** interaction screening and pill identification only after a suitable validated provider and clinical governance are in place.
6. **Commerce and fulfilment:** M-Pesa/card checkout, order lifecycle, pickup/delivery and reconciliation.
7. **Release validation:** mobile usability, accessibility, privacy/security testing, clinical content review, failure-mode tests and staff training.

## 6. Acceptance criteria

- Every sensitive feature is opt-in, has a clear purpose and can be disabled.
- Notification previews are discreet by default.
- Users can tell verified clinical data from their own entries and automated estimates.
- Offline content is visibly marked with its last sync time; live stock/prices never masquerade as current offline data.
- Clinical alerts identify their source and limitations and provide a safe route to a pharmacist/clinician.
- No feature is marked “live” until its dependency, security controls and end-to-end tests pass.
