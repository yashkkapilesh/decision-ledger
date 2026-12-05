---
id: 9
title: Retry a failed payment once
status: accepted
date: 2026-07-23
owner: EM
deciders: [EM, PM]
tags: [payments, reliability]
links: [PAY-233]
---

# 0009. Retry a failed payment once

## Context

About 1.2% of payments fail on a network timeout and succeed when the buyer tries again.

## Options considered

- **Retry once after 3 seconds** (chosen)

## Decision

When the processor times out, retry the payment once after 3 seconds, with the same idempotency key.

## Consequences

A buyer can wait up to 6 seconds on a timeout. The spinner copy says the payment is still processing.

## Links

- PAY-233
