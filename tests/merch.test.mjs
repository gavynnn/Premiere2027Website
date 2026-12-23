import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterQuestion } from '../server/filter.mjs';
import { answerLinks } from '../server/reply-links.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('merch.html');
const locale = read('locale.js');

test('Batch 1 has three matching design sheets, front/back views and correct price tiers', () => {
  const products = [...html.matchAll(/<article class="merch-product">([\s\S]*?)<\/article>/g)].map(match => match[1]);
  assert.equal(products.length, 3);
  const tees = ['Rp 90.000', 'Rp 100.000'];
  for (const [index, name, id, asset, prices] of [
    [0, 'Ringer Tee', 'ringer', 'ringer-tee', tees],
    [1, 'Baby Tee', 'baby', 'baby-tee', tees],
    [2, 'Long Sleeve', 'long', 'long-sleeve', ['Rp 110.000']]
  ]) {
    const product = products[index];
    assert.ok(product.includes('<h2>' + name + '</h2>'));
    assert.ok(product.includes('data-design="' + id + '"'));
    assert.ok(html.includes('id="' + id + '-sheet" href="assets/merch/' + asset + '.webp"'));
    for (const side of ['front', 'back']) {
      assert.ok(html.includes('id="' + id + '-' + side + '"'));
      assert.ok(product.includes('data-side="' + side + '"'));
    }
    const active = [...product.matchAll(/data-side="(\w+)" aria-pressed="true"/g)];
    assert.equal(active.length, 1);
    assert.ok(product.includes('href="#' + id + '-' + active[0][1] + '"'));
    assert.deepEqual([...product.matchAll(/<dd>(.*?)<\/dd>/g)].map(match => match[1]), prices);
    assert.equal(product.includes('Early bird'), prices.length === 2);
    assert.equal(product.includes('merch.regular'), prices.length === 2);
  }
  assert.match(html, /merch.next[\s\S]*Keychains and more/);
});

test('both order links use the poster’s form ID, with no forced Google account', () => {
  const form = 'https://docs.google.com/forms/d/e/1FAIpQLSdLX2O-gNn7rQsXKK-A4kSrSOqbLS7yAGJLUUMPuGrrdkxdfw/viewform';
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/docs\.google\.com\/[^"]+)"[^>]*>/g)];
  assert.deepEqual(links.map(m => m[1]), [form, form]);
  for (const [tag] of links) assert.match(tag, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /href="assets\/merch\/batch-1\.webp"/);
  assert.match(html, /wa\.me\/6281993250610"[^>]*>[^]*?Felicity <span>0819-9325-0610/);
  assert.match(html, /wa\.me\/6289521398854"[^>]*>[^]*?Carren <span>0895-2139-8854/);
});

test('preorder dates agree in the static page, English and Indonesian', () => {
  for (const date of ['2026-12-19', '2027-01-12']) {
    assert.ok(html.includes('datetime="' + date + '"'));
    assert.equal(locale.split(date).length - 1, 2);
  }
  for (const [, key] of html.matchAll(/data-i18n(?:-\w+)?="(merch\.\w+)"/g)) {
    assert.equal(locale.split('"' + key + '":').length - 1, 2, key);
  }
});

test('Astra accepts product questions and offers the reviewed merch destination', () => {
  const facts = JSON.parse(read('server/event-facts.json'));
  for (const message of ['Ringer Tee', 'baby-tee', 'long sleeve', 'keychains', 'gantungan kunci']) {
    assert.ok(filterQuestion(message).ok, message);
    const reply = answerLinks({ in_scope: true, answer: '', language: 'en' }, [], { files: [] }, message);
    assert.deepEqual(reply.actions, ['merch']);
  }
  for (const price of ['Rp 90.000', 'Rp 100.000', 'Rp 110.000']) assert.ok(facts.merchandise.includes(price));
  assert.match(read('chat.js'), /merch: '\/merch\.html\?lang=' \+ safeLanguage/);
});
