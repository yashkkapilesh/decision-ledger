---
id: 1
title: Stripe as the only payment processor
status: superseded
date: 2026-03-12
owner: PM
deciders: [PM, EM, Finance]
tags: [payments]
superseded_by: 13
links: [PAY-101]
source: Checkout kickoff, 2026-03-12
---

# 0001. Stripe as the only payment processor

## Context

The new checkout needs a card processor before the first build sprint. We are a team of six and cannot run two payment integrations in year one.

## Options considered

- **Stripe** (chosen)
- Adyen
- Braintree

## Decision

We will route every card payment through Stripe for the first release.

## Consequences

One integration to build and monitor. EU card fees are higher than with a local acquirer; Finance accepts that until EU volume passes 20% of orders.

## Links

- PAY-101
