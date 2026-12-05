---
id: 5
title: Multi-step checkout first
status: superseded
date: 2026-05-07
owner: Design
deciders: [Design, PM]
tags: [ux, conversion]
superseded_by: 11
links: [UX-33]
---

# 0005. Multi-step checkout first

## Context

Usability sessions showed buyers lose their place in long forms on small screens.

## Options considered

- **Three steps: address, delivery, payment** (chosen)
- One page with collapsible sections

## Decision

Ship a three-step checkout first and test a one-page layout later.

## Consequences

More page loads. Each step gets its own analytics event so we can see where buyers leave.

## Links

- UX-33
