# Mamo Sandbox Integration — Technical Support Exercise

A minimal Node.js/Express app demonstrating three Mamo flows in the sandbox:
a **one-time inline payment** (checkout embedded in the page, no redirect), a
**Pro Plan — AED 49/month subscription** payment link, and a **webhook receiver**
that logs charge.succeeded, charge.failed, subscription.succeeded and
subscription.failed.

## Run it

    cp .env.example .env      # paste the sandbox API key from the exercise brief
    npm install
    node server.js            # -> http://localhost:3000

    # second terminal: expose the webhook endpoint publicly
    ngrok http 3000           # copy the https URL into PUBLIC_WEBHOOK_URL in .env
                              # restart the server, then register once:
    curl -X POST http://localhost:3000/api/register-webhook

Test cards: 4659 1055 6905 1157 (success) · 4242 4242 4242 4242 (success, 3DS
password Checkout1!) · 4567 3613 2598 1788 (decline). CVV 123, expiry 01/28.

## What happens end-to-end when a customer clicks "Subscribe"

1. Our server calls Mamo's POST /links API with the plan details plus a
   subscription object (frequency: monthly). Mamo returns a hosted payment link.
2. The customer's browser opens that link — Mamo's secure page, so card details
   never touch our server.
3. The customer enters their details and card (plus 3DS bank verification if
   required); Mamo attempts the **first charge immediately** and saves the card
   for renewals.
4. Mamo redirects the customer to our return_url or failure_return_url,
   appending the charge ID and status to the URL (our receipt pages display these).
5. Separately, Mamo sends a subscription.succeeded (or .failed) webhook to our
   registered endpoint. Our server verifies the shared-secret header, logs the
   payload, and replies 200 OK — the receipt that tells Mamo "delivered, don't retry."
6. Every renewal repeats step 5, so our system always knows if the monthly charge worked.

The redirect informs the **customer**; the webhook informs **our system**. Never
rely on the redirect alone — customers close tabs.

## "My customer says they paid, but I never got a webhook" — first, second, third

**1. Did the payment actually succeed, in the right environment?** Look the charge
up in the dashboard / GET /charges/{id}. "Paid" often means "tried to pay" — I hit
this myself: my first test charge was declined with "Email is missing" because my
payment link had no customer email; the decline reason named the missing field, and
adding customer details to POST /links fixed it. No successful charge = no webhook
to hunt. Sandbox registrations also never fire for live payments, or vice versa.

**2. Is a webhook registered, for the right event, at a live URL?** List the
webhooks: correct https URL, still reachable (my ngrok URL changes on every
restart — a stale registration silently points at a dead tunnel), and the relevant
event in enabled_events (subscription renewals fire subscription.*, not
charge.succeeded — a common miss). Registration can also fail loudly: a malformed
value in my .env made Mamo reject it with VALIDATION_ERROR: url not a valid URL
format — always read the registration response, not just fire it.

**3. Did Mamo send it and the receiver reject or drop it?** Check delivery
attempts (the ngrok inspector at localhost:4040 shows every incoming request and
my server's response). Then the receiving side: non-200 responses — an auth check
rejecting the Authorization header (mine returns 401 on a secret mismatch), a
body-parser crash, a firewall, or a slow handler timing out. A manual curl POST to
the endpoint splits "Mamo never sent it" from "my server refused it."

## Files

- server.js — Mamo API calls (/links, /webhooks) + webhook receiver at POST /webhooks/mamo
- public/index.html — shop page; embeds the inline widget via checkout-inline-2.0.0.min.js
- public/success.html, public/failure.html — receipt pages that display the redirect params

**AI note:** I built this with an AI assistant as a step-by-step guide against
Mamo's public docs. I typed and ran every step myself, hit and debugged real
errors (rich-text file corruption, wrong-folder paths, a stale server process,
the missing-email decline, the webhook URL validation failure), and I can walk
through any part of the code and the debugging above.
