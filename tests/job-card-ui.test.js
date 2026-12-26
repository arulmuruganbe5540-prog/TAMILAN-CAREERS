const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('index.html', 'utf8');

test('all inline JavaScript blocks parse', () => {
  const blocks = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  assert.ok(blocks.length > 0, 'script blocks should exist');
  for (const [, attrs, source] of blocks) {
    if (/application\\/ld\\+json/i.test(attrs) || !source.trim()) continue;
    assert.doesNotThrow(() => new vm.Script(source), 'inline script should parse');
  }
});

test('job cards show distinct centered role and organization boxes', () => {
  const start = html.indexOf('function jobCard(j){');
  const end = html.indexOf('const list=', start);
  const card = html.slice(start, end);
  assert.match(card, /class="job-pair"/);
  assert.match(card, /வேலை \\/ பதவி/);
  assert.match(card, /நிறுவனம் \\/ துறை/);
  assert.match(card, /dleft\\(j\\.lastDate\\)/);
});

test('government, private and international category menus use the red menu wrapper', () => {
  assert.match(html, /t==='dept'\\?'<div class="job-category-menu">/);
  assert.match(html, /key=type==='pvt'\\?'pCat':'iCat'/);
  assert.match(html, /categories=type==='pvt'\\?PCATS:ICATS/);
  assert.match(html, /\\.job-category-menu \\.chip\\{background:#8f1024/);
});

test('job detail page shows expiry and handles an unannounced deadline', () => {
  assert.match(html, /class="expiry-line">விண்ணப்ப நிலை:/);
  assert.match(html, /கடைசி தேதி அறிவிக்கப்படவில்லை/);
  assert.match(html, /class="job-detail-title"/);
});
