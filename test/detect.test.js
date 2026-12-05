import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detect, scoreSentence, titleFrom, extractOptions, extractLinks, referencedNumbers, relate, isAgreement, sentences } from '../src/detect.js';
import { loadConversation, conversationFromText } from '../src/ingest.js';
import { loadLedger } from '../src/ledger.js';
import { SLACK, NOTES, DECISIONS } from './helpers.js';

test('decision phrases score high; questions, hedges and "not decided" score low', () => {
  for (const s of ["We decided to drop guest checkout for v1.", "Final call: ship it Friday.", "Let's go with Loqate for the UK.", 'Agreed in standup: retries stay at one.', 'Decision: launch wallets one at a time.', 'We settled on monthly billing.']) assert.ok(scoreSentence(s).score >= 0.5, s);
  for (const s of ['Should we decide on refunds?', 'Has anyone decided on the email copy?', 'I think we might move the promo code.', 'We have not decided on pricing yet.', 'Once we decide on the vendor, we can start.', "Let's go with... thoughts?"]) assert.ok(scoreSentence(s).score < 0.5, s);
});

test('titles drop the decision phrase', () => {
  assert.equal(titleFrom("Let's go with Loqate for address autocomplete, starting in the UK."), 'Loqate for address autocomplete, starting in the UK');
  assert.equal(titleFrom('Final call: we drop saved cards on mobile web for v2.'), 'Drop saved cards on mobile web for v2');
  assert.equal(titleFrom("Apple Pay: we're going with a 9 December launch."), 'Apple Pay: 9 December launch');
  assert.equal(titleFrom('We decided to show delivery estimates as a range.'), 'Show delivery estimates as a range');
  assert.ok(titleFrom('We decided to ' + 'really '.repeat(30) + 'ship.').length <= 80);
});

test('options, chosen option, links and references', () => {
  const o = extractOptions(['Option A: keep saved cards on mobile web. Option B: drop them for v2 and revisit in Q1.'], 'Final call: we drop saved cards on mobile web for v2 and revisit in Q1.');
  assert.deepEqual(o.map((x) => [x.text, x.chosen, x.key]), [['Keep saved cards on mobile web', false, 'A'], ['Drop them for v2 and revisit in Q1', true, 'B']]);
  const v = extractOptions(['For address autocomplete, Loqate vs Google Places. Loqate is cheaper.'], "Let's go with Google Places.");
  assert.deepEqual(v.map((x) => [x.text, x.chosen]), [['Loqate', false], ['Google Places', true]]);
  assert.deepEqual(extractOptions(['no options here'], 'We decided X.'), []);
  assert.deepEqual(extractLinks(['See PAY-260 and https://x.example/a, plus PDR-3.']), ['https://x.example/a', 'PAY-260']);
  assert.deepEqual(referencedNumbers('no change to decision 9 or PDR-0012'), [9, 12]);
  assert.ok(isAgreement('Agreed.') && isAgreement('+1') && isAgreement('Works for me, support will update the macros.'));
  assert.ok(!isAgreement('Agreed that we should revisit the whole pricing model with finance and legal next quarter before deciding'));
  assert.deepEqual(sentences('One. Two? Three!'), ['One.', 'Two?', 'Three!']);
});

test('relate: resolves proposals, reaffirms explicit references, spots already-recorded decisions', () => {
  const l = loadLedger(DECISIONS);
  assert.equal(relate('Drop saved cards on mobile web', 'we drop saved cards on mobile web', l)?.kind, 'resolves');
  assert.equal(relate('Retries stay at one attempt', 'retries stay at one attempt; no change to decision 9', l)?.kind, 'reaffirms');
  assert.equal(relate('Coupon field collapses into a link in the order summary', 'the coupon field collapses into a link in the order summary', l)?.kind, 'recorded');
  assert.equal(relate('Something unrelated entirely', 'we decided on a new logo', l), null);
});

test('detects the five Slack decisions with owners, agreeing roles and relations', () => {
  const l = loadLedger(DECISIONS);
  const d = detect(loadConversation(SLACK), { ledger: l });
  assert.equal(d.messages, 19);
  assert.deepEqual(d.candidates.map((c) => c.title), [
    'Drop saved cards on mobile web for v2 and revisit in Q1',
    'Loqate for address autocomplete, starting in the UK and Ireland',
    'Apple Pay: 9 December launch for iOS Safari only',
    'Payment retries stay at one attempt; no change to decision 9',
    'Show delivery estimates on the product page as a date range, not a single date',
  ]);
  const [cards, loqate] = d.candidates;
  assert.equal(cards.owner, 'PM');
  assert.deepEqual(cards.deciders, ['PM', 'EM', 'Design']);
  assert.equal(cards.related?.number, 12);
  assert.deepEqual(loqate.deciders, ['PM', 'Finance', 'Design']);
  assert.ok(cards.confidence > loqate.confidence - 0.1 && cards.confidence <= 1);
  assert.equal(d.rejected.length, 5);
  assert.ok(d.rejected.some((r) => /refunds/.test(r.text) && r.reason === 'question'));
});

test('detection is deterministic and threshold-controlled', () => {
  const c = loadConversation(SLACK);
  assert.deepEqual(detect(c), detect(c));
  assert.equal(detect(c, { minConfidence: 0.81 }).candidates.length, 2);
  assert.equal(detect(conversationFromText('Should we ship?\nMaybe next week.')).candidates.length, 0);
});

test('meeting notes: speaker-less "Decision:" and "Agreed:" lines', () => {
  const d = detect(loadConversation(NOTES), { ledger: loadLedger(DECISIONS) });
  assert.deepEqual(d.candidates.map((c) => c.title), ['Launch wallets one at a time, Apple Pay first', 'Coupon field collapses into an "Add a code" link in the order summary']);
  assert.equal(d.candidates[1].related?.kind, 'recorded');
  assert.equal(d.candidates[0].date, '2026-11-26');
  assert.equal(d.candidates[0].line, 15);
});
