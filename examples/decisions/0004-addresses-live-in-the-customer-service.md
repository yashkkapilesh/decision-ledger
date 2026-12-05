---
id: 4
title: Addresses live in the customer service
status: accepted
date: 2026-04-16
owner: EM
deciders: [EM, Engineering]
tags: [architecture]
links: [ARCH-7]
---

# 0004. Addresses live in the customer service

## Context

Checkout and the account page both edit addresses. Two copies drift apart.

## Options considered

- Checkout keeps its own address table
- **The customer service owns addresses; checkout reads and writes through its API** (chosen)

## Decision

Addresses are stored only in the customer service. Checkout calls its API.

## Consequences

Checkout depends on the customer service being up. We add a 2-second timeout and let buyers type an address by hand if it fails.

## Links

- ARCH-7
