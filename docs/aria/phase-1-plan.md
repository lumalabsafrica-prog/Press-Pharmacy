# Aria Assistant — Phase 1 delivery plan

## Confirmed decisions

| Decision | Selection |
|---|---|
| Audience | Patients and staff, with separate permissions and experiences |
| Assistant | Aria Assistant |
| AI provider | OpenAI API |
| Health knowledge | Professionally reviewed Press Care content only |
| Professional handoff | Internal pharmacist/clinic dashboard |
| Production deployment | Explicitly out of scope |

## Phase 1 outcome

Deliver a controlled patient-facing assistant for general health information and Press Care service navigation. It must identify itself as AI, use only approved content, recognise high-risk requests, and route patient-specific questions to a human professional.

This phase does not enable professional AI tooling, clinical-record access, diagnosis, treatment recommendations, prescription approval or dispensing decisions.

## Work packages

### P0 — Governance and readiness
- Name a registered clinical owner and operational escalation owner.
- Approve intended use, prohibited use, emergency wording and review process.
- Complete a Kenya Data Protection Act/privacy impact review before handling health data.
- Define staff roles, handoff service hours, urgency categories and response-time expectations.
- Approve the knowledge source register and content review template.

### P1 — Secure foundation
- Confirm Supabase project, Auth configuration and environment separation.
- Add a server-side Aria gateway, preferably a Supabase Edge Function.
- Configure OpenAI API key only as a server secret.
- Verify caller JWT and role on the server.
- Add request validation, rate limiting, CORS allowlist, timeouts and safe error handling.
- Add minimum metadata audit events; do not persist full chat content by default.

### P2 — Reviewed knowledge
- Create a content register with source, owner, reviewer, version, review date and expiry.
- Start with Press Care service descriptions, approved general health education and approved medicine information.
- Exclude unreviewed web content and model memory as clinical authority.
- Require source labels in responses; abstain when evidence is missing or out of date.

### P3 — Patient experience
- Add Aria entry point and chat screen to the existing React app.
- Show clear AI disclosure, scope, privacy notice and emergency notice.
- Provide suggested intents: general health information, medicine information, clinic services, appointment help and contact the care team.
- Make keyboard, screen-reader and mobile interactions accessible.
- Do not show a working-send state until the secure backend is connected.

### P4 — Human handoff
- Create an authenticated staff queue with pharmacy/clinic routing.
- Require explicit patient consent before sending a summary.
- Keep the summary minimal and label it AI-generated / unverified.
- Add staff claim, status, resolution and audit trail.
- Prevent duplicate handoff tasks on retries.

### P5 — Verification and pilot
- Run safety, privacy, access-control, abuse, accessibility and regression tests.
- Have the clinical owner review every test result and approved response template.
- Pilot with synthetic test cases only until governance and security gates are met.
- Monitor escalation rates, unsupported-answer reports, handoff completion and incidents.
- Do not expand to patient-specific data until separately approved.

## Acceptance criteria

- OpenAI key is never present in browser code, source maps or repository.
- Unauthenticated or unauthorised callers cannot access staff functions or patient-linked data.
- Patient and staff roles are enforced server-side and by database policies.
- Aria only uses approved, current knowledge for health answers and identifies sources.
- High-risk prompts trigger the approved escalation response.
- Unsupported questions produce an abstention and human handoff option.
- No diagnosis, prescribing, medication-change or dispensing decision is generated as an instruction.
- Full chat transcripts are not persisted by default.
- Staff handoff requires consent, is access-controlled and is auditable.
- Automated tests use synthetic data only.
- Production deployment remains a separate, explicitly approved action.

## Suggested delivery sequence

1. Governance and Supabase readiness.
2. Gateway and security tests.
3. Reviewed knowledge ingestion and retrieval.
4. Patient UI and integration.
5. Staff handoff queue.
6. Clinical validation and limited pilot.

This plan is a delivery baseline. It does not claim that Supabase, OpenAI, authentication, clinical content or the dashboard are already configured.
