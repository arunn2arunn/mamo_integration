require("dotenv").config();
const express = require("express");
const app = express();
app.use(express.json());
app.use(express.static("public"));

// ---- The one helper that talks to Mamo (key + JSON handled here) ----
async function mamo(endpoint, method, body) {
  const res = await fetch(process.env.MAMO_BASE_URL + endpoint, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.MAMO_API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  console.log("Mamo replied to", method, endpoint, "->", JSON.stringify(data));
  return data;
}

// ---- Job 1: create a one-time INLINE payment link ----
app.post("/api/create-inline-payment", async (req, res) => {
  const link = await mamo("/links", "POST", {
    title: "One-off test payment",
    amount: 25,
    amount_currency: "AED",
    link_type: "inline",
    first_name: "Test", last_name: "Customer", email: "test@example.com",
    return_url: "http://localhost:3000/success.html",
    failure_return_url: "http://localhost:3000/failure.html",
  });
  res.json({ payment_url: link.payment_url, id: link.id });
});

// ---- Job 2: create the Pro Plan subscription link ----
app.post("/api/create-subscription", async (req, res) => {
  const link = await mamo("/links", "POST", {
    title: "Pro Plan",
    description: "Pro Plan - AED 49/month",
    amount: 49,
    amount_currency: "AED",
    first_name: "Test", last_name: "Customer", email: "test@example.com",
    return_url: "http://localhost:3000/success.html",
    failure_return_url: "http://localhost:3000/failure.html",
    subscription: { frequency: "monthly", frequency_interval: 1 },
  });
  res.json({ payment_url: link.payment_url, id: link.id });
});

// ---- Job 3a: the webhook mailbox (Mamo calls US here) ----
app.post("/webhooks/mamo", (req, res) => {
  if (req.headers["authorization"] !== process.env.MAMO_WEBHOOK_SECRET) {
    return res.status(401).send("unauthorized");
  }
  console.log("=== Webhook received:", req.body.event_type, "===");
  console.log(JSON.stringify(req.body, null, 2));
  res.status(200).send("ok");
});

// ---- Job 3b: one-time registration - tell Mamo where the mailbox is ----
app.post("/api/register-webhook", async (req, res) => {
  const hook = await mamo("/webhooks", "POST", {
    url: process.env.PUBLIC_WEBHOOK_URL + "/webhooks/mamo",
    enabled_events: ["charge.succeeded", "charge.failed",
                     "subscription.succeeded", "subscription.failed"],
    auth_header: process.env.MAMO_WEBHOOK_SECRET,
  });
  res.json(hook);
});

app.listen(3000, () => console.log("Running on http://localhost:3000"));
