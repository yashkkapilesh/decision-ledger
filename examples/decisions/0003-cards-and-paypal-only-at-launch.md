---
id: 3
title: Cards and PayPal only at launch
status: accepted
date: 2026-04-02
owner: PM
deciders: [PM, EM]
tags: [payments]
links: [PAY-140]
---

# 0003. Cards and PayPal only at launch

## Context

Payment methods beyond cards add QA and support load. PayPal is 18% of orders on the old checkout.

## Options considered

- Cards only
- **Cards and PayPal** (chosen)
- Cards, PayPal, Apple Pay and Google Pay

## Decision

Launch with cards and PayPal. Wallets come after launch, one at a time.

## Consequences

Wallet users fall back to cards at launch. Support gets a macro explaining when wallets arrive.

## Links

- PAY-140
