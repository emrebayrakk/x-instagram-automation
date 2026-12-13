// lib/download.js: panelden indirme önce eklentinin indirme API'sini kullanır: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const code = readFileSync(new URL('../extension/lib/download.js', import.meta.url), 'utf8');

function load(chrome) {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'chrome-extension://abc/sidepanel/index.html' });
  const w = dom.window;
  w.URL.createObjectURL = () => 'blob:chrome-extension://abc/1';
  w.URL.revokeObjectURL = () => {};
  if (chrome) w.chrome = chrome;
  w.eval(code);
  return w;
}

test('plan dosyası eklentinin indirme API\'siyle iner', async () => {
  const calls = [];
  const w = load({ downloads: { download: async (o) => { calls.push(o); return 1; } } });
  const how = await w.xoDownload('x-otomasyon-erk-takciler.json', '{"a":1}', 'application/json');
  assert.equal(how, 'api');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].filename, 'x-otomasyon-erk-takciler.json');
  assert.equal(calls[0].url, 'blob:chrome-extension://abc/1');
});

test('API yoksa ya da hata verirse bağlantıyla iner', async () => {
  const w = load(null);
  let clicked = null;
  w.HTMLAnchorElement.prototype.click = function () { clicked = this.download; };
  assert.equal(await w.xoDownload('kayit.txt', 'x', 'text/plain'), 'anchor');
  assert.equal(clicked, 'kayit.txt');

  const w2 = load({ downloads: { download: async () => { throw new Error('no'); } } });
  let clicked2 = null;
  w2.HTMLAnchorElement.prototype.click = function () { clicked2 = this.download; };
  assert.equal(await w2.xoDownload('a:b/c.json', 'x', 'application/json'), 'anchor');
  assert.equal(clicked2, 'a-b-c.json');
});
