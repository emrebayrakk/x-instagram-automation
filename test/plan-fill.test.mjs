// Plan çalıştırıcısının "eksik kalan takipleri tamamla" davranışı: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function helpers() {
  const ctx = { globalThis: null };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('extension/lib/defaults.js'), ctx);
  return ctx;
}

test('adım sayısından ödünç alınanlar düşülür', () => {
  const g = helpers();
  assert.equal(g.xoStepCount({ id: 'a', count: 15 }, {}), 15);
  assert.equal(g.xoStepCount({ id: 'a', count: 15 }, { a: 5 }), 10);
  assert.equal(g.xoStepCount({ id: 'a', count: 15 }, { a: 20 }), 0);
});

test('eksik, aynı türden sonraki adımdan alınır', () => {
  const g = helpers();
  const steps = [
    { id: 's1', kind: 'follow', count: 15 }, { id: 'w1', kind: 'wait' },
    { id: 'l1', kind: 'like', count: 10 }, { id: 's2', kind: 'follow', count: 15 }
  ];
  const src = g.xoPlanFillSource(steps, 0, 5, {});
  assert.equal(src.step.id, 's2');
  assert.equal(src.n, 5);
  assert.equal(g.xoPlanFillSource(steps, 0, 5, { s2: 13 }).n, 2);
  assert.equal(g.xoPlanFillSource(steps, 0, 5, { s2: 15 }), null);
  assert.equal(g.xoPlanFillSource(steps, 3, 5, {}), null); // sonraki takip adımı yok
  assert.equal(g.xoPlanFillSource(steps, 2, 5, {}), null); // beğeni adımı tamamlanmaz
});

test('tamamlama seçeneği: varsayılan sonraki adım, eski değerler okunur', () => {
  const g = helpers();
  const fill = (v) => g.xoNormPlans({ plans: [{ id: 'p', steps: [], fill: v }] }).plans[0].fill;
  assert.equal(fill(undefined), 'next');
  assert.equal(fill(true), 'next');
  assert.equal(fill(false), 'off');
  assert.equal(fill('following'), 'following');
  assert.equal(fill('off'), 'off');
});

test('aynı hesabın takip ettiklerinden tamamlama, kotayı yine sonraki adımdan düşer', () => {
  const g = helpers();
  const steps = [
    { id: 's1', kind: 'follow', count: 15, source: 'followers', target: 'ali' },
    { id: 's2', kind: 'follow', count: 15, source: 'followers', target: 'veli' }
  ];
  const src = g.xoPlanFillSource(steps, 0, 5, {}, 'following');
  assert.equal(src.step.source, 'following');
  assert.equal(src.step.target, 'ali');
  assert.equal(src.budget.id, 's2');
  assert.equal(src.n, 5);
  // Kaynak zaten takip edilenlerse takipçilerine geçer.
  assert.equal(g.xoPlanFillSource([{ ...steps[0], source: 'following' }, steps[1]], 0, 5, {}, 'following').step.source, 'followers');
  // Hesap olmayan kaynakta sonraki adımın kaynağı kullanılır.
  const search = [{ id: 'q', kind: 'follow', count: 15, source: 'search', target: 'kitap' }, steps[1]];
  assert.equal(g.xoPlanFillSource(search, 0, 5, {}, 'following').step.id, 's2');
  // Sonraki takip adımı yoksa plan toplamı aşılmasın diye tamamlanmaz.
  assert.equal(g.xoPlanFillSource([steps[0]], 0, 5, {}, 'following'), null);
  assert.equal(g.xoPlanFillSource(steps, 0, 5, {}, 'off'), null);
});

// Arka planı sahte chrome API'leriyle çalıştırıp bir planı uçtan uca yürüt.
function background(plan) {
  const store = { queuePlans: { plans: [plan], activeId: plan.id } };
  const started = [];
  const noop = () => {};
  const ev = () => ({ addListener: noop });
  const chrome = {
    storage: {
      local: {
        async get(keys) {
          const out = {};
          for (const k of [].concat(keys)) if (k in store) out[k] = structuredClone(store[k]);
          return out;
        },
        async set(o) { Object.assign(store, structuredClone(o)); },
        async remove(k) { delete store[k]; }
      },
      onChanged: ev()
    },
    sidePanel: { setPanelBehavior: async () => {}, open: async () => {} },
    action: { onClicked: ev() },
    windows: { getLastFocused: async () => ({ id: 1 }) },
    alarms: { create: noop, clear: async () => {}, getAll: async () => [], onAlarm: ev() },
    tabs: {
      query: async () => [{ id: 1, lastAccessed: 1 }],
      create: async () => ({ id: 1 }),
      update: async () => ({}),
      reload: async () => {},
      sendMessage: async (id, m) => { if (m.type === 'run') started.push(structuredClone(store.tasks[m.task])); return { ok: true }; },
      onRemoved: ev(), onUpdated: ev()
    },
    runtime: { onMessage: ev(), onInstalled: ev(), onStartup: ev(), getURL: (p) => p },
    i18n: { getUILanguage: () => 'tr' }
  };
  const ctx = { chrome, console, setTimeout, clearTimeout, structuredClone, importScripts: noop };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('extension/lib/defaults.js'), ctx);
  vm.runInContext(read('extension/background.js') +
    '\nglobalThis.__t = { startPlan, queueOnTaskEnd, queueSerial, HANDLERS };', ctx);
  const t = ctx.__t;
  // Görevi içerik betiği gibi bitir: sayaçları yaz, taskEnd gönder.
  async function finishTask(task, done, status = 'done') {
    store.tasks[task].counts = { done, skipped: 0, errors: 0 };
    await t.HANDLERS.taskEnd({ task, status }, { tab: { id: 1 } });
    await t.queueSerial(async () => {});
  }
  const logs = () => (store.logs || []).map((l) => l.key);
  return { store, started, t, finishTask, logs };
}

const followOf = (rec) => rec.overrides.x.follow;

test('eksik kalan takip sonraki adımın kaynağından tamamlanır ve o adımdan düşülür', async () => {
  const plan = {
    id: 'p', name: 'P', steps: [
      { id: 'a', kind: 'follow', count: 15, source: 'followers', target: 'ali' },
      { id: 'w', kind: 'wait', minutes: 15 },
      { id: 'b', kind: 'follow', count: 15, source: 'followers', target: 'veli' }
    ]
  };
  const bg = background(plan);
  await bg.t.queueSerial(() => bg.t.startPlan('p'));
  assert.equal(followOf(bg.started[0]).sourceUser, 'ali');
  assert.equal(followOf(bg.started[0]).maxPerSession, 15);

  await bg.finishTask('xFollow', 10); // ali'nin listesi 10'da bitti
  assert.equal(bg.started.length, 2);
  assert.equal(followOf(bg.started[1]).sourceUser, 'veli');
  assert.equal(followOf(bg.started[1]).maxPerSession, 5);
  assert.equal(bg.store.queueRun.phase, 'task');
  assert.ok(bg.logs().includes('queueFill'));

  await bg.finishTask('xFollow', 5);
  assert.equal(bg.store.queueRun.phase, 'wait');
  assert.equal(bg.store.queueRun.borrow.b, 5);
  assert.ok(bg.logs().includes('queueFillDone'));
});

test('seçenek kapalıysa eksik tamamlanmaz', async () => {
  const plan = {
    id: 'p', name: 'P', fill: 'off', steps: [
      { id: 'a', kind: 'follow', count: 15, target: 'ali' },
      { id: 'w', kind: 'wait', minutes: 15 },
      { id: 'b', kind: 'follow', count: 15, target: 'veli' }
    ]
  };
  const bg = background(plan);
  await bg.t.queueSerial(() => bg.t.startPlan('p'));
  await bg.finishTask('xFollow', 10);
  assert.equal(bg.started.length, 1);
  assert.equal(bg.store.queueRun.phase, 'wait');
});

test('sonraki adım ödünç verdiği kadar az takip eder', async () => {
  const plan = {
    id: 'p', name: 'P', steps: [
      { id: 'a', kind: 'follow', count: 15, target: 'ali' },
      { id: 'b', kind: 'follow', count: 15, target: 'veli' }
    ]
  };
  const bg = background(plan);
  await bg.t.queueSerial(() => bg.t.startPlan('p'));
  await bg.finishTask('xFollow', 12);
  await bg.finishTask('xFollow', 3); // tamamlama
  assert.equal(followOf(bg.started[2]).sourceUser, 'veli');
  assert.equal(followOf(bg.started[2]).maxPerSession, 12);
});

test('takip ettiklerinden tamamlama uçtan uca: aynı hesabın listesi açılır', async () => {
  const plan = {
    id: 'p', name: 'P', fill: 'following', steps: [
      { id: 'a', kind: 'follow', count: 15, source: 'followers', target: 'ali' },
      { id: 'w', kind: 'wait', minutes: 15 },
      { id: 'b', kind: 'follow', count: 15, source: 'followers', target: 'veli' }
    ]
  };
  const bg = background(plan);
  await bg.t.queueSerial(() => bg.t.startPlan('p'));
  await bg.finishTask('xFollow', 9);
  const f = followOf(bg.started[1]);
  assert.equal(f.sourceList, 'following');
  assert.equal(f.sourceUser, 'ali');
  assert.equal(f.maxPerSession, 6);
  assert.ok(bg.logs().includes('queueFillFollowing'));
  await bg.finishTask('xFollow', 6);
  assert.equal(bg.store.queueRun.phase, 'wait');
  assert.equal(bg.store.queueRun.borrow.b, 6);
});
