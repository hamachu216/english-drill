import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILES, DRILLS, slots } from '../core.js';

const read = (f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const levels = FILES.map(read), [patterns, qa, colloc, replies, backchannels, talks] = DRILLS.map(read), files = [...levels, patterns, qa, colloc, replies, backchannels, talks];

test('levels are 1..N in file order', () => assert.deepEqual(levels.map((f) => f.level), levels.map((_, i) => i + 1)));

test('deck and card ids are globally unique and prefixed by their deck', () => {
  const decks = files.flatMap((f) => f.decks);
  const ids = decks.flatMap((d) => d.cards.map((c) => (assert.ok(c.id.startsWith(d.id + '-'), c.id), c.id)));
  assert.equal(new Set(decks.map((d) => d.id)).size, decks.length);
  assert.equal(new Set(ids).size, ids.length);
});

test('every card has ja and en; refs are https links', () => {
  for (const d of files.flatMap((f) => f.decks)) {
    assert.ok(d.title && d.cards.length, d.id);
    for (const r of d.refs ?? []) assert.match(r.url, /^https:\/\//, d.id);
    for (const c of d.cards) assert.ok(c.ja?.trim() && (c.en ?? c.examples?.[0]?.en)?.trim(), c.id);
  }
});

// Research phrases are said from memory, so each is one idea of at most twelve words (the user's choice).
test('research phrases (Lv3–5) are short: at most twelve words', () => {
  for (const c of levels.slice(2).flatMap((f) => f.decks.flatMap((d) => d.cards))) assert.ok(c.en.split(' ').length <= 12, `${c.id}: ${c.en}`);
});

// A review is asked only in a form already met, and a weak topic is taught its forms one by one, so a deck that mixes
// grammar (the past perfect and the present perfect progressive …) names each card's form — all its cards or none.
test('grammar forms: a deck names a form on every card or on none, and a named deck has two forms or more', () => {
  for (const d of levels.slice(0, 2).flatMap((f) => f.decks)) {
    const forms = d.cards.map((c) => c.form);
    if (forms.every((x) => x == null)) continue;
    assert.ok(forms.every((x) => /^[a-z]+(-[a-z]+)*$/.test(x ?? '')), d.id);
    assert.ok(new Set(forms).size >= 2, d.id);
  }
  for (const c of levels.slice(2).flatMap((f) => f.decks.flatMap((d) => d.cards))) assert.equal(c.form, undefined, c.id);
});

test('the daily grammar decks (Lv1–2) each explain their grammar in one line', () => {
  for (const d of levels.slice(0, 2).flatMap((f) => f.decks)) assert.ok(d.note?.trim(), d.id);
});

const QA_OPENERS = ['p-limit', 'p-nottested', 'p-because', 'p-diff', 'p-reason', 'p-depends', 'p-plan', 'p-apply'];
test('sentence frames: every card reuses its frame with different content', () => {
  assert.equal(patterns.kind, 'pattern');
  for (const d of patterns.decks) {
    assert.ok(d.frame.includes('...') && d.ja && d.note, d.id);
    // A review is asked in a sentence of its frame never answered: 16 sentences, 20 for the frames that open a Q&A answer.
    assert.ok(d.cards.length >= (QA_OPENERS.includes(d.id) ? 20 : 16), `${d.id}: a fresh sentence for each review`);
    for (const c of d.cards) assert.ok(c.en.startsWith(d.frame.split('...')[0].trim()) && slots(d.frame, c.en).every(Boolean) && slots(d.frame, c.en).length, `${c.id}: fits its frame, so its phrases can be shown`);
    assert.equal(new Set(d.cards.map((c) => c.en)).size, d.cards.length, d.id);
  }
});

test('questions: an English question with its meaning, what to include, an answer frame and example answers; follow-ups per topic', () => {
  assert.equal(qa.kind, 'qa');
  for (const d of qa.decks) {
    assert.ok(d.follow.length >= 2 && d.follow.every((f) => f.q && f.ja && f.points && f.frame && f.en), d.id);
    for (const c of d.cards) assert.ok(c.q.endsWith('?') && c.points?.trim() && !c.keys && c.frame.includes('...') && c.more?.trim(), c.id);
  }
});

// A reply is the first thing said under pressure, so it is short: one job, at most eight words (the user's choice).
test('Q&A handling: every reply is short, each with the situation it answers', () => {
  assert.equal(replies.kind, 'reply');
  const handling = replies.decks;
  for (const d of handling) {
    assert.ok(d.cards.length >= 6 && (d.refs ?? []).every((r) => r.url.startsWith('https://')), d.id); // the handout's decks cite it; the original ones (r-close) have no refs
    for (const c of d.cards) assert.ok(c.scene?.trim() && !('q' in c) && c.frame.includes('...') && /[。？]$/.test(c.ja) && c.en.split(' ').length <= 8, c.id);
  }
});

// Phrases for hedging, restating and closing an answer: frames to fill (As far as I know, …) and stock phrases to write down.
test('Q&A hedges, restatements and answer closings: their frames and stock phrases are practiced', () => {
  const frames = new Map(patterns.decks.map((d) => [d.frame, d]));
  for (const f of ['In other words, ...', 'To be more precise, ...', 'As far as I know, ...', 'To the best of our knowledge, ...', 'In my opinion, ...']) assert.ok(frames.get(f)?.cards.length >= 8, f);
  const asked = replies.decks.flatMap((d) => d.cards.slice(0, -2)).map((c) => c.en);
  for (const p of ['Does that answer your question?', 'Does that make sense?', 'Please let me know if anything is unclear.']) assert.ok(asked.includes(p), p);
});

// Defence phrases (confirming the question, asking to repeat, the point first) are daily replies.
test('Q&A defence phrases are daily replies', () => {
  const asked = replies.decks.flatMap((d) => d.cards.slice(0, -2)).map((c) => c.en);
  for (const p of ['Are you asking about', 'Are you asking if', 'Do you mean', 'Sorry, could you repeat the question?', 'Could you speak a little slower?', 'Yes, exactly.', 'Not quite.', 'In this context,']) assert.ok(asked.some((t) => t.includes(p)), p);
});

// The mock Q&A's first hint is the order of a PREP answer. Only the first topic is written that way so far.
test('the first Q&A topic names what to include in the order of a PREP answer: point, reason, example', () => {
  for (const c of qa.decks[0].cards) assert.match(c.points, /^結論：.+ → 理由：.+ → 具体例：.+$/, c.id);
});

test('listening: a talk of four to six sentences, a task, and the one sentence of the talk that answers it', () => {
  assert.equal(talks.kind, 'listening');
  const cards = talks.decks.flatMap((d) => d.cards);
  for (const c of cards) {
    const sentences = c.text.split(/(?<=[.?!])\s+/);
    assert.ok(sentences.length >= 4 && sentences.length <= 6, `${c.id}: ${sentences.length} sentences`);
    assert.ok(sentences.includes(c.en), `${c.id}: the sentence to write is one of the talk's, as written`);
    assert.doesNotMatch(c.text, /\b(do not|does not|could not|cannot|I am|I will|I would)\b/, `${c.id}: spoken English contracts (don't, I'm, I'll), and those are the sounds that are hard to catch`);
    assert.ok(c.scene?.trim() && /[。？]$/.test(c.task) && /[。？]$/.test(c.ja) && c.textJa.includes(c.ja), c.id);
  }
  assert.equal(new Set(cards.map((c) => c.text)).size, cards.length, 'no talk twice');
});

test('backchannels: each function lists its reactions, and every answer opens with one of them', () => {
  assert.equal(backchannels.kind, 'backchannel');
  const stem = (p) => p.replace(/\s*\.\.\.$/, '').replace(/[.!?,]$/, '');
  for (const d of backchannels.decks) {
    assert.ok(d.note && d.basic.length >= 2 && Array.isArray(d.more) && d.cards.length >= 5, d.id);
    for (const c of d.cards) {
      assert.ok(/[.?!]$/.test(c.said) && /[。？]$/.test(c.saidJa) && /[。？]$/.test(c.ja), c.id);
      assert.ok([...d.basic, ...d.more].some((p) => c.en.startsWith(stem(p))), `${c.id}: opens with a reaction of its function`);
    }
  }
});

test('adjective + preposition: every pair has its fields and at least two sentences in different scenes', () => {
  assert.equal(colloc.kind, 'colloc');
  const PREPS = ['about', 'at', 'by', 'for', 'from', 'in', 'of', 'to', 'with'];
  assert.deepEqual(colloc.decks.map((d) => d.prep), PREPS, 'one deck per preposition, in order');
  const pairs = colloc.decks.flatMap((d) => d.cards), sentences = pairs.flatMap((c) => c.examples);
  assert.equal(new Set(pairs.map((c) => c.collocation)).size, pairs.length, 'each pair once');
  for (const d of colloc.decks) assert.ok(d.note && d.refs.some((r) => r.url.includes('englishclub.com')), d.id);
  for (const c of pairs) {
    assert.ok(c.adj && c.ja && c.note && [1, 2, 3].includes(c.difficulty), c.id);
    assert.equal(c.collocation, `${c.adj} ${c.prep}`, c.id);
    assert.ok(c.examples.length >= 2 && new Set(c.examples.map((e) => e.scene)).size >= 2, `${c.id}: several contexts`);
    for (const e of c.examples) {
      assert.ok(e.id.startsWith(c.id + '-') && e.ja && ['daily', 'lab', 'meeting', 'conference'].includes(e.scene), e.id);
      assert.ok(!e.ja.includes('|'), `${e.id}: the Japanese is the prompt, with no stray marks`);
      assert.match(e.en, new RegExp(`\\b${c.adj} ${c.prep}\\b`, 'i'), `${e.id}: the pair appears as written, so it can be highlighted`);
      assert.ok(!(e.also ?? []).includes(c.prep), e.id);
    }
  }
  assert.equal(new Set(sentences.map((e) => e.id)).size, sentences.length);
  assert.equal(new Set(sentences.map((e) => e.en)).size, sentences.length, 'no sentence twice');
  for (const scene of ['daily', 'lab', 'meeting', 'conference'])
    assert.ok(sentences.filter((e) => e.scene === scene).length >= sentences.length * 0.15, `${scene}: at least 15% of the sentences`);
});

test('adjective + preposition: the pairs that change meaning with the preposition are all there', () => {
  const have = new Set(colloc.decks.flatMap((d) => d.cards.map((c) => c.collocation)));
  for (const pair of ['happy about', 'happy with', 'angry about', 'angry at', 'angry with', 'disappointed at', 'disappointed in',
    'disappointed with', 'surprised at', 'surprised by', 'skilled at', 'skilled in', 'interested in', 'good at', 'satisfied with'])
    assert.ok(have.has(pair), pair);
});

