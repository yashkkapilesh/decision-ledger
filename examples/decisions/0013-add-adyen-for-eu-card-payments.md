---
id: 13
title: Add Adyen for EU card payments
status: accepted
date: 2026-11-03
owner: PM
deciders: [PM, Finance, EM]
tags: [payments]
supersedes: [1]
links: [PAY-301]
---

# 0013. Add Adyen for EU card payments

## Context

EU orders reached 27% of volume in October, past the 20% line set in 0001. Local acquiring through Adyen cuts EU card fees by about 0.4 points.

## Options considered

- Stay on Stripe only
- **Route EU cards through Adyen, keep Stripe for everything else** (chosen)

## Decision

From 1 December, EU-issued cards go through Adyen. Stripe handles all other cards and PayPal stays as is.

## Consequences

Two processors to monitor. Refunds must go back through the processor that took the payment.

## Links

- PAY-301
