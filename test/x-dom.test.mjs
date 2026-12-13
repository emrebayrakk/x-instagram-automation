// content/x-dom.js'i eski ve yeni X arayüzü örneklerine karşı dener: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const code = readFileSync(new URL('extension/content/x-dom.js', root), 'utf8');

function load(fixture) {
  const html = readFileSync(new URL(`test/fixtures/${fixture}`, root), 'utf8');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://x.com/home' });
  // jsdom innerText'i bilmez; testte textContent yeterli.
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', {
    get() { return this.textContent; }
  });
  dom.window.eval(code);
  return { X: dom.window.XDOM, doc: dom.window.document };
}

for (const fixture of ['x-legacy.html', 'x-new.html']) {
  const isNew = fixture === 'x-new.html';

  test(`${fixture}: arayüz türü`, () => {
    const { X } = load(fixture);
    assert.equal(X.isNew(), isNew);
  });

  test(`${fixture}: hesap adı ve oturum`, () => {
    const { X } = load(fixture);
    assert.equal(X.detectUsername(), 'emre_test');
    assert.equal(X.looksSignedIn(), true);
  });

  test(`${fixture}: ana akış sekmeleri`, () => {
    const { X } = load(fixture);
    assert.equal(X.feedTabs().length, 2);
  });

  test(`${fixture}: ilk gönderi`, () => {
    const { X } = load(fixture);
    const [first] = X.tweets();
    const info = X.tweetInfo(first);
    assert.equal(info.id, '1866000000000000001');
    assert.equal(info.author, 'alice');
    assert.match(info.text, /yazilim/);
    assert.equal(info.likeable, true);
    assert.equal(info.verified, true);
    assert.equal(info.noPhoto, false);
    assert.equal(info.social, false);
    assert.equal(info.reply, false);
    assert.equal(info.promoted, false);
    assert.ok(Number.isFinite(info.at), 'tarih okunmalı (time ya da gönderi kimliği)');
  });

  test(`${fixture}: beğenilmiş ve yeniden gönderilmiş gönderi`, () => {
    const { X } = load(fixture);
    const second = X.tweets()[1];
    const info = X.tweetInfo(second);
    assert.equal(info.author, 'bob');
    assert.equal(info.likeable, false);
    assert.equal(info.noPhoto, true);
    assert.equal(X.action(second, 'like').on, true);
    assert.equal(X.action(second, 'retweet').on, true);
    assert.equal(X.action(X.tweets()[0], 'like').on, false);
  });

  test(`${fixture}: takip listesi satırları`, () => {
    const { X } = load(fixture);
    const rows = [...X.cells()].map((c) => X.parseCell(c)); // jsdom dizisini Node dizisine çevir
    assert.deepEqual(rows.map((r) => r.handle), ['alice', 'bob', 'carol'], 'sağ sütundaki öneriler sayılmamalı');
    const [alice, bob, carol] = rows;
    assert.equal(alice.canFollow, true);
    assert.equal(alice.canUnfollow, false);
    assert.equal(alice.verified, true);
    assert.equal(bob.canUnfollow, true);
    assert.equal(bob.followsYou, true);
    assert.equal(carol.pending, true);
    assert.equal(carol.canFollow, false);
    assert.equal(carol.canUnfollow, false);
    if (isNew) {
      assert.equal(bob.noPhoto, true);
      assert.equal(carol.protected, true);
      assert.match(alice.bio, /software/);
    } else {
      assert.equal(bob.protected, true);
      assert.match(alice.bio, /bio text/);
    }
  });

  test(`${fixture}: onay penceresi ve yeniden gönderi menüsü`, () => {
    const { X } = load(fixture);
    assert.equal(X.confirmButton().textContent.trim(), 'Unfollow');
    assert.equal(X.confirmButton(X.snapshotDialogs()), isNew ? null : X.confirmButton(),
      'önceden açık pencere yok sayılmalı (eski arayüzde etiket her zaman bulunur)');
    assert.match(X.undoRepostItem().textContent, /Undo repost/);
  });
}

test('x-new.html: yeni arayüze özel durumlar', () => {
  const { X } = load('x-new.html');
  const t = X.tweets();
  assert.equal(t.length, 5, 'alıntılanan gönderi ayrı sayılmamalı');
  const info = t.map((a) => X.tweetInfo(a));
  assert.equal(info[1].text, 'liked post', 'alıntının metni karışmamalı');
  assert.equal(info[2].social, true, 'yeniden gönderi satırı');
  assert.equal(info[3].promoted, true, 'reklam');
  assert.equal(info[3].id, '');
  assert.equal(info[4].reply, true, 'yanıt');
  // Snowflake kimliğinden tarih: 1866000000000000001 → Aralık 2024
  assert.equal(new Date(X.idTime('1866000000000000001')).getUTCFullYear(), 2024);
});

// Satırları <li> olmayan, takip düğmesi yalnızca metinle tanınan sayfa (ör. ileride değişen bir liste).
function loadHtml(body) {
  const dom = new JSDOM(`<!doctype html><html data-app-version="test"><body>${body}</body></html>`,
    { runScripts: 'outside-only', url: 'https://x.com/emre_test/following' });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  dom.window.eval(code);
  return { X: dom.window.XDOM, doc: dom.window.document };
}

const row = (h, label, extra = '') => `<div class="row"><a href="/${h}"><img src="https://pbs.twimg.com/profile_images/1/a.jpg"></a>
  <div><a href="/${h}">Ad ${h}</a><span>@${h}</span>${extra}</div><button type="button">${label}</button></div>`;

test('li olmayan satırlar takip düğmesinden bulunur', () => {
  const { X } = loadHtml(`<main><div>${row('ali', 'Takip ediliyor')}${row('veli', 'Takip et')}${row('blockfan', 'Following')}</div></main>
    <aside><div>${row('reklam', 'Takip et')}</div></aside>`);
  const list = [...X.cells()].map((c) => X.parseCell(c));
  assert.deepEqual(list.map((c) => c.handle), ['ali', 'veli', 'blockfan']);
  assert.deepEqual(list.map((c) => c.canUnfollow), [true, false, true]);
  assert.equal(list[1].canFollow, true);
  const d = X.diag();
  assert.equal(d.ui, 'new');
  assert.equal(d.cells, 3);
});

test('onay penceresinde engelle ya da sessize al asla seçilmez', () => {
  const { X, doc } = loadHtml(`<main></main><div role="dialog"><h2>@ali</h2>
    <button>Sessize al</button><button>Engelle @ali</button><button>Takibi bırak</button></div>`);
  assert.equal(X.confirmButton(new Set(), X.RE.unfollow).textContent, 'Takibi bırak');
  doc.querySelector('[role=dialog] button:last-child').remove();
  assert.equal(X.confirmButton(new Set(), X.RE.unfollow), null);
});

test('satırın tamamı bağlantı ya da data-href olduğunda da satır bulunur', () => {
  const { X } = loadHtml(`<nav><ul><li><a href="/emre_test"><img src="https://pbs.twimg.com/profile_images/9/me.jpg">Profil</a></li></ul></nav>
    <main><div>
      <div role="link" data-href="/zeynoss"><div><span>zeynoss</span><span>@sinirliqueen</span></div><button>Takip et</button></div>
      <a href="/m3hmetkara"><span>Mehmet Kara</span><span>@m3hmetkara</span><button>Takip ediliyor</button></a>
      <div><div><span>Zehra</span><span>@xzehraland</span><span>Seni takip ediyor</span></div><button aria-label="Takip et @xzehraland">Takip et</button></div>
    </div></main>`);
  const list = [...X.cells()].map((c) => X.parseCell(c));
  assert.deepEqual(list.map((c) => c.handle), ['zeynoss', 'm3hmetkara', 'xzehraland']);
  assert.deepEqual(list.map((c) => c.canFollow), [true, false, true]);
  assert.equal(list[2].followsYou, true);
});
