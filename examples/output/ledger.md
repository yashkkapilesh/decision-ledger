# 4 decisions never left Slack

Decision ledger for **Checkout** (`examples/decisions`). The ledger holds 15 decisions since 12 Mar: 9 in force, 3 reversed after 119 days on the median. 4 more were made in Slack and never written down. Each one is drafted below, ready to file.

**9** in force · **3** reversed · **2** awaiting a call · **4** found in Slack, not recorded · **5** entries flagged

## Ledger

| No. | Date | Decision | Owner | Status |
| --- | --- | --- | --- | --- |
| 0001 | 12 Mar 2026 | ~~Stripe as the only payment processor~~ | PM | Superseded by 0013 |
| 0002 | 19 Mar 2026 | ~~Require an account before checkout~~ | PM | Superseded by 0006 |
| 0003 | 2 Apr 2026 | Cards and PayPal only at launch | PM | In force |
| 0004 | 16 Apr 2026 | Addresses live in the customer service | EM | In force |
| 0005 | 7 May 2026 | ~~Multi-step checkout first~~ | Design | Superseded by 0011 |
| 0006 | 28 May 2026 | Allow guest checkout | PM | In force |
| 0007 | 11 Jun 2026 | Tax-inclusive prices in the EU | Finance | In force |
| 0008 | 2 Jul 2026 | No buy now, pay later in 2026 | Dana Whitfield | In force |
| 0009 | 23 Jul 2026 | Retry a failed payment once | EM | In force |
| 0010 | 13 Aug 2026 | Address autocomplete from a postal API | PM | Proposed (114 days open) |
| 0011 | 3 Sep 2026 | One-page checkout behind a flag | Design | In force |
| 0012 | 1 Oct 2026 | Saved cards on mobile web | PM | Proposed (65 days open) |
| 0013 | 3 Nov 2026 | Add Adyen for EU card payments | PM | In force |
| 0014 | 20 Nov 2026 | Accept crypto payments | PM | Rejected |
| 0015 | 28 Nov 2026 | Coupon field moves to the order summary | Design | In force |
| draft | 1 Dec 2026 | _Drop saved cards on mobile web for v2 and revisit in Q1_ | PM | Not recorded, resolves proposed 0012 |
| draft | 2 Dec 2026 | _Loqate for address autocomplete, starting in the UK and Ireland_ | PM | Not recorded, resolves proposed 0010 |
| draft | 2 Dec 2026 | _Apple Pay: 9 December launch for iOS Safari only_ | Head of Product | Not recorded |
| draft | 3 Dec 2026 | _Show delivery estimates on the product page as a date range, not a single date_ | PM | Not recorded |

## Found in Slack (5)

19 messages read from `examples/slack-export`.

- **Drop saved cards on mobile web for v2 and revisit in Q1** (0.85, PM, 1 Dec 2026): resolves proposed 0012
  > Final call: we drop saved cards on mobile web for v2 and revisit in Q1.
- **Loqate for address autocomplete, starting in the UK and Ireland** (0.80, PM, 2 Dec 2026): resolves proposed 0010
  > Let's go with Loqate for address autocomplete, starting in the UK and Ireland.
- **Apple Pay: 9 December launch for iOS Safari only** (0.75, Head of Product, 2 Dec 2026)
  > Apple Pay: we're going with a 9 December launch for iOS Safari only.
- **Payment retries stay at one attempt; no change to decision 9** (0.60, EM, 3 Dec 2026): reaffirms 0009
  > Agreed in standup: payment retries stay at one attempt; no change to decision 9.
- **Show delivery estimates on the product page as a date range, not a single date** (0.90, PM, 3 Dec 2026)
  > We decided to show delivery estimates on the product page as a date range, not a single date.

Ruled out: "Saved cards on mobile web (decision 12 is still open)." (not decided yet); "Should we decide on refunds as store credit before the holiday returns start?" (question); "Not decided yet." (not decided yet); "I think we might move the promo code below the total on mobile too." (hedged); "Has anyone decided on the order confirmation email copy?" (question, not decided yet).

## Reversals (3)

| Reversed | Replaced by | Stood for |
| --- | --- | ---: |
| 0001 Stripe as the only payment processor | 0013 Add Adyen for EU card payments | 236 days |
| 0002 Require an account before checkout | 0006 Allow guest checkout | 70 days |
| 0005 Multi-step checkout first | 0011 One-page checkout behind a flag | 119 days |

## Ledger hygiene: 1 error, 7 warnings

| File | Rule | Problem | Fix |
| --- | --- | --- | --- |
| `0002-require-an-account-before-checkout.md:4` | PDR010 error | Marked superseded, but superseded_by is empty (0006 says it replaces this one). | Add superseded_by: 6, or run decision-ledger supersede 2 --by 6. |
| `0008-no-buy-now-pay-later-in-2026.md:6` | PDR008 warning | The owner field holds a person's name, not a role. | Replace it with the accountable role (e.g. Head of Product). People change teams; roles stay. |
| `0009-retry-a-failed-payment-once.md:18` | PDR007 warning | Only one option is listed, so nobody can see what was turned down. | List the alternatives that were on the table (doing nothing counts) and bold the chosen one. |
| `0010-address-autocomplete-from-a-postal-api.md:4` | PDR011 warning | Proposed 114 days ago and still waiting for a call. | Decide it (accepted or rejected), or say in the record what is blocking it. |
| `0010-address-autocomplete-from-a-postal-api.md:23` | PDR012 warning | The decision says "to be chosen", so nothing has been decided yet. | Write the decision once it is made, or keep the status as proposed and note what it waits on. |
| `0012-saved-cards-on-mobile-web.md:4` | PDR011 warning | Proposed 65 days ago and still waiting for a call. | Decide it (accepted or rejected), or say in the record what is blocking it. |
| `0012-saved-cards-on-mobile-web.md:22` | PDR012 warning | The decision says "TBD", so nothing has been decided yet. | Write the decision once it is made, or keep the status as proposed and note what it waits on. |
| `0012-saved-cards-on-mobile-web.md:26` | PDR013 warning | ## Consequences is empty. | Say what changes, who is affected and what trade-off you accepted. |

---

Generated locally by [decision-ledger](https://github.com/yashkkapilesh/decision-ledger), part of the PM tools family.
