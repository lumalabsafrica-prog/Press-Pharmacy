# Aria Assistant — architecture

Status: Proposed Phase 1 architecture  
Product: Press Care Pharmacy and Clinic Services  
AI provider: OpenAI API  
Knowledge policy: Professionally reviewed content only  
Professional handoff: Internal pharmacist/clinic dashboard

## Product boundary

Aria is a healthcare information and service-navigation assistant. It is not a clinician, diagnostic service, prescriber, dispensing authority, or emergency response service. Qualified professionals retain responsibility for clinical decisions.

Phase 1 is a limited patient-facing pilot. A separate professional-facing experience is planned, but is not enabled by this foundation.

## Request flow

1. React client sends a message to the Press Care server endpoint over HTTPS.
2. Server authenticates the user and derives permissions from trusted, server-verified identity and database records. Never trust a role supplied in the request body or editable user metadata.
3. Server applies validation, size limits, rate limits, consent checks and safety routing.
4. Server retrieves only approved, current, versioned knowledge relevant to the request.
5. Server calls OpenAI using a server-side secret. The browser never receives the OpenAI API key.
6. Response is checked against safety requirements and includes approved source references where applicable.
7. If professional review is needed, server creates a minimal handoff task for the authorised staff dashboard.
8. Security events are recorded without copying unnecessary clinical content into logs.

## Logical components

- React UI: patient chat, accessible controls, clear AI identity, safety notices and handoff status.
- Aria gateway: authenticated server-side orchestration, validation, safety policy, throttling and provider adapter.
- OpenAI API: language understanding and response generation; no direct browser calls.
- Reviewed knowledge store: content approved by the Press Care clinical owner, with source, reviewer, version, review date and expiry/review date.
- Supabase Auth and Postgres: identity, roles, consent, knowledge metadata, handoff queue and audit events, protected by least-privilege access and RLS.
- Staff dashboard: authenticated pharmacist/clinic queue for human follow-up.

## Data minimisation

Phase 1 must not send patient records, identity numbers, phone numbers, prescription images, diagnoses, medication histories or other directly identifying health information to the model. The initial pilot answers general questions using reviewed content and routes patient-specific questions to staff. Do not persist full chat transcripts by default. Store only minimum operational metadata under an approved retention schedule.

OpenAI API data is not used for model training by default, but abuse-monitoring retention and endpoint-specific application-state retention still apply. Review current OpenAI data controls and account eligibility before considering personal or health data. Do not assume Zero Data Retention is enabled.

## Security requirements

- Require a valid authenticated session for account-linked functions.
- Verify JWTs server-side. Use trusted app-level role assignments, not user-editable metadata.
- Enforce authorisation in the server and database; hiding UI controls is not access control.
- Enable RLS on every exposed table and write explicit owner/staff policies.
- Keep OpenAI and Supabase secret keys out of client bundles and Git.
- Apply rate limits, input length limits, abuse protection and request timeouts.
- Use strict CORS allowlists and safe error messages.
- Avoid logging prompts, responses, tokens, identifiers or clinical details.
- Keep an auditable record of knowledge versions used and staff handoff events.
- Use idempotency for handoff creation.
- Fail closed: if authentication, knowledge retrieval, safety checks or the provider fail, show a safe fallback and offer staff contact; never invent an answer.

## Clinical safety boundaries

Aria may explain general information from approved Press Care material, explain how to access services, help prepare questions for a professional, and collect a minimal description to route a request to staff after notice and consent.

Aria must not diagnose, rule out disease, prescribe, recommend individualised treatment, change doses, approve dispensing, tell users to start/stop/combine medicines, or claim patient-specific medicine safety. It must not invent stock, prices, opening hours, appointment availability or clinical sources.

Potential emergency symptoms trigger concise instructions to seek immediate in-person emergency care or contact local emergency services. Do not attempt to complete a normal chat flow first. Exact wording and local contacts require clinical-owner approval.

## Human handoff

The handoff payload contains only what is necessary: authenticated patient reference, category, urgency band, user-approved summary, consent timestamp and creation time. Staff see tasks only according to assigned permissions. The dashboard labels summaries as AI-generated and unverified; staff verify facts with the patient.

## Environments and release gates

- Local/development and production secrets are configured separately in Supabase Edge Function secrets.
- OpenAI API key is named OPENAI_API_KEY; never commit a real value.
- No production secrets, database migrations or deployments are part of this architecture PR.
- No live patient data in development or automated tests.
- Before pilot: clinical-owner approval, Kenyan privacy/data-protection review, threat model, RLS verification, safety test pass, escalation ownership and incident process.

## Technology choice

The repository currently has a React 19 + Vite frontend. Supabase and the AI gateway are proposed integrations, not yet configured. Use a server-side adapter around OpenAI so model choice and request format can change without coupling the UI to the provider. Supabase Edge Functions are the preferred initial gateway once the Supabase project and authentication model are confirmed.
