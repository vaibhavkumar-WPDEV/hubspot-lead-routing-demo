# Lead Routing Demo: Website Form to HubSpot

A working demo of the lead flow most B2B sites need: a form submission is cleaned, checked for duplicates, scored, matched to an existing HubSpot contact or created, routed to the right sales rep, and turned into a deal when it is worth one.

**Live demo:** https://vaibhavkumar-wpdev.github.io/hubspot-lead-routing-demo/

## What you can try

- **Live demo.** Fill the "Book a demo" form as a high-fit lead, an existing contact, an APAC lead or a low-fit lead. The run log shows every step and the exact HubSpot API request and response, against a sample CRM in the page. Send the same submission twice to see the duplicate check stop it.
- **Workflow.** The flow step by step, the way it is built in n8n, Make or a HubSpot custom code action, with retries and a failed-leads fallback.
- **Rules.** The scoring, stage thresholds and owner routing in plain words.

## What it shows

- Data cleaning before anything touches the CRM: name case, lowercase email, phone in international format, free email domains flagged.
- Idempotency: a `submission_id` check, so retries and double clicks never create a second contact or deal.
- One search, then one create or update call with every property: 2 to 4 HubSpot calls per lead.
- Owner routing: keep an existing owner, enterprise override, territory by region, round robin in APAC.
- Lifecycle stage that only moves forward, matching how HubSpot treats it.
- Deals created in the same call that links them to the contact (default deal-to-contact association).
- Current date-based HubSpot API paths (`/crm/objects/2026-09/...`).

## Notes

Nothing is sent to HubSpot. The CRM, owners, contacts, emails and amounts are all made up.

Plain HTML, CSS and JavaScript, no build step.

## License

MIT. Source Sans 3 is used under the SIL Open Font License (see `FONT-LICENSE-OFL.txt`).
