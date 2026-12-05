---
id: 11
title: One-page checkout behind a flag
status: accepted
date: 2026-09-03
owner: Design
deciders: [Design, PM, EM]
tags: [ux, conversion]
supersedes: [5]
links: [UX-61, EXP-9]
---

# 0011. One-page checkout behind a flag

## Context

The three-step test lost to the one-page prototype by 3.1 points of conversion on mobile (EXP-9, 21 days, 48,000 sessions).

## Options considered

- Keep three steps and polish them
- **One page with collapsible sections, rolled out behind a flag** (chosen)

## Decision

Replace the three-step checkout with a one-page layout, rolled out behind the checkout_one_page flag.

## Consequences

The step analytics events are retired and replaced with section events.

## Links

- UX-61
- EXP-9
