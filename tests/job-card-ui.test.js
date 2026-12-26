const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('index.html', 'utf8');

test('all inline JavaScript blocks parse', () => {
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length > 0, 'script blocks should exist');
  for (const [, attrs, source] of blocks) {
    if (/application\/ld\+json/i.test(attrs) || !source.trim()) continue;
    assert.doesNotThrow(() => new vm.Script(source), 'inline script should parse');
  }
});

test('job cards show distinct centered role and organization boxes', () => {
  const start = html.indexOf('function jobCard(j){');
  const end = html.indexOf('const list=', start);
  const card = html.slice(start, end);
  assert.ok(card.includes('class="job-pair"'));
  assert.ok(card.includes('வேலை / பதவி'));
  assert.ok(card.includes('நிறுவனம் / துறை'));
  assert.ok(card.includes('dleft(j.lastDate)'));
});

test('government, private and international category menus use the red menu wrapper', () => {
  assert.ok(html.includes("t==='dept'?'<div class=\"job-category-menu\">'+body+'</div>':body"));
  assert.ok(html.includes("key=type==='pvt'?'pCat':'iCat'"));
  assert.ok(html.includes("categories=type==='pvt'?PCATS:ICATS"));
  assert.ok(html.includes('.job-category-menu .chip{background:#8f1024'));
});

test('private and international category filters only show categories backed by job data', () => {
  assert.ok(html.includes('const availableCategories=categories.filter(c=>all.some(j=>j.cat===c[0]));'));
  assert.ok(html.includes("const selectedCategory=availableCategories.some(c=>c[0]===S.f[key])?S.f[key]:'';"));
  assert.ok(html.includes("const categoryMenu=availableCategories.length?`"));
  assert.ok(html.includes("availableCategories.map(c=>[c[0],c[1],all.filter(j=>j.cat===c[0]).length])"));
});

test('red tab styling is scoped only to government job tabs', () => {
  assert.ok(html.includes('class="tabs govt-tabs"'), 'government tab group should carry its own styling scope');
  assert.ok(html.includes('.govt-tabs{background:#8f1024'));
  assert.ok(html.includes('.govt-tabs button{color:#fff'));
  assert.ok(html.includes('.govt-tabs button.on{background:#fff'));
  assert.ok(!html.includes('.tabs{background:#8f1024'), 'generic tabs must not receive the red theme');
  assert.ok(!html.includes('.tabs button{color:#fff'), 'generic tab buttons must retain their original theme');
});

test('job detail page shows expiry and handles an unannounced deadline', () => {
  assert.ok(html.includes('class="expiry-line">விண்ணப்ப நிலை:'));
  assert.ok(html.includes('கடைசி தேதி அறிவிக்கப்படவில்லை'));
  assert.ok(html.includes('class="job-detail-title"'));
});
