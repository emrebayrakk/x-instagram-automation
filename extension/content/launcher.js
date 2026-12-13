// X ve Instagram sayfalarının sağ altındaki yüzen düğme: tıklayınca eklenti paneli sayfanın içinde,
// düğmenin yanında baloncuk gibi açılır (panel sayfası bir iframe'de; tüm özellikleri aynen çalışır).
// Sitenin kendi sağ alt düğmelerinin (mesajlar, Grok…) üstüne binmemek için onların üzerinde durur.
// Bir görev bu sitede çalışırken yeşil bir halka ve nabız gösterir. Dikey olarak sürüklenebilir;
// konumu hatırlanır. Üzerine gelince çıkan küçük × düğmeyi bu sekme için gizler.
// Sayfanın stillerinden etkilenmemesi için kapalı bir Shadow DOM içinde çizilir.
(function () {
  'use strict';
  if (window.top !== window || globalThis.XO_LAUNCHER) return;
  globalThis.XO_LAUNCHER = true;

  const host = location.hostname.replace(/^www\./, '');
  const platform = host === 'instagram.com' ? 'ig' : 'x';
  const HIDE_KEY = 'xo-launcher-hidden';
  const POS_KEY = 'launcherPos2'; // 2.9.0'daki konum sitenin düğmelerine biniyordu; yeni varsayılanla başla
  const DEFAULT_BOTTOM = 104;    // X ve Instagram'ın sağ alttaki yüzen düğmelerinin üstü
  const TASK_PLATFORM = { xLike: 'x', xUnfollow: 'x', xFollow: 'x', xClean: 'x', igFollow: 'ig', igScan: 'ig', igUnfollow: 'ig' };

  const TEXT = {
    tr: { open: 'X Otomasyon panelini aç', shut: 'Paneli kapat', busy: 'Görev çalışıyor', hide: 'Bu sekmede gizle' },
    en: { open: 'Open the X Otomasyon panel', shut: 'Close the panel', busy: 'A task is running', hide: 'Hide on this tab' },
    de: { open: 'X Otomasyon-Panel öffnen', shut: 'Panel schließen', busy: 'Eine Aufgabe läuft', hide: 'In diesem Tab ausblenden' },
    es: { open: 'Abrir el panel de X Otomasyon', shut: 'Cerrar el panel', busy: 'Hay una tarea en curso', hide: 'Ocultar en esta pestaña' },
    fr: { open: 'Ouvrir le panneau X Otomasyon', shut: 'Fermer le panneau', busy: 'Une tâche est en cours', hide: 'Masquer dans cet onglet' },
    it: { open: 'Apri il pannello X Otomasyon', shut: 'Chiudi il pannello', busy: "Un'attività è in corso", hide: 'Nascondi in questa scheda' }
  };
  let lang = 'tr';
  const t = (k) => (TEXT[lang] || TEXT.en)[k];

  // × ile gizlendiyse düğme bu sekmede çizilmez; araç çubuğundaki simge yine de paneli açabilir.
  let gone = false;
  let dead = false;
  try { gone = sessionStorage.getItem(HIDE_KEY) === '1'; } catch { /* yok say */ }

  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };

  const root = document.createElement('div');
  root.id = 'xo-launcher-root';
  root.style.cssText = 'all: initial; position: fixed; z-index: 2147483000; right: 0; bottom: 0; width: 0; height: 0;';
  const shadow = root.attachShadow({ mode: 'closed' });

  shadow.innerHTML = `
<style>
  :host { all: initial; }
  .wrap {
    position: fixed; right: 20px; bottom: var(--xo-bottom, 104px);
    display: flex; align-items: center; gap: 8px; flex-direction: row-reverse;
    font: 500 13px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased; user-select: none; touch-action: none;
  }
  .fab {
    position: relative; width: 46px; height: 46px; border-radius: 16px; border: 0; padding: 0; cursor: pointer;
    display: grid; place-items: center; color: #fff;
    background:
      radial-gradient(120% 120% at 20% 10%, rgba(255,255,255,.28), rgba(255,255,255,0) 45%),
      linear-gradient(140deg, #6d5dfc 0%, #8b5cf6 45%, #ec4899 100%);
    box-shadow: 0 10px 28px -8px rgba(109,93,252,.65), 0 2px 6px rgba(0,0,0,.25), inset 0 0 0 1px rgba(255,255,255,.18);
    transition: transform .18s cubic-bezier(.2,.8,.2,1), box-shadow .18s ease, border-radius .25s ease;
  }
  .fab:hover { transform: translateY(-2px) scale(1.04); border-radius: 16px; box-shadow: 0 14px 34px -8px rgba(109,93,252,.75), 0 3px 8px rgba(0,0,0,.25), inset 0 0 0 1px rgba(255,255,255,.25); }
  .fab:active { transform: scale(.96); }
  .fab:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
  .fab svg { width: 22px; height: 22px; filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
  .dot {
    position: absolute; top: -3px; right: -3px; width: 13px; height: 13px; border-radius: 50%;
    background: #22c55e; box-shadow: 0 0 0 2.5px #0b0b10; display: none;
  }
  .busy .dot { display: block; }
  .busy .fab::after {
    content: ""; position: absolute; inset: -4px; border-radius: 19px; border: 2px solid rgba(34,197,94,.75);
    animation: xo-pulse 1.8s ease-out infinite;
  }
  @keyframes xo-pulse { 0% { opacity: .9; transform: scale(1); } 100% { opacity: 0; transform: scale(1.22); } }
  .tip {
    pointer-events: none; white-space: nowrap; padding: 7px 10px; border-radius: 10px; color: #f4f4f7;
    background: rgba(17,17,24,.86); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    box-shadow: 0 6px 20px rgba(0,0,0,.3), inset 0 0 0 1px rgba(255,255,255,.08);
    opacity: 0; transform: translateX(6px); transition: opacity .15s ease, transform .15s ease;
  }
  .wrap:hover .tip, .fab:focus-visible ~ .tip { opacity: 1; transform: none; }
  .close {
    position: absolute; top: -8px; left: -8px; width: 20px; height: 20px; border-radius: 50%; border: 0; padding: 0;
    display: grid; place-items: center; cursor: pointer; color: #fff; background: rgba(17,17,24,.9);
    box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); opacity: 0; transform: scale(.8);
    transition: opacity .15s ease, transform .15s ease;
  }
  .close svg { width: 10px; height: 10px; }
  .wrap:hover .close, .close:focus-visible { opacity: 1; transform: none; }
  .dragging .fab { cursor: grabbing; transform: scale(1.06); }
  .dragging .tip, .open .tip, .open .close { opacity: 0; pointer-events: none; }
  .open .fab { border-radius: 50%; }
  .ic-close { display: none; }
  .open .ic-bolt { display: none; }
  .open .ic-close { display: block; }

  /* Sayfa içindeki panel: düğmenin solunda, baloncuk gibi açılır. */
  .pop {
    position: fixed; right: 78px; bottom: var(--xo-pop-bottom, 24px);
    width: min(400px, calc(100vw - 96px)); height: var(--xo-pop-h, 620px);
    border-radius: 20px; overflow: hidden; background: #0b0b10;
    box-shadow: 0 24px 60px -12px rgba(0,0,0,.55), 0 8px 20px rgba(0,0,0,.3), inset 0 0 0 1px rgba(255,255,255,.08);
    transform-origin: var(--xo-origin, 100% 100%);
    opacity: 0; transform: translateX(10px) scale(.96); visibility: hidden;
    transition: opacity .18s ease, transform .22s cubic-bezier(.2,.8,.2,1), visibility 0s linear .22s;
  }
  .pop.show { opacity: 1; transform: none; visibility: visible; transition: opacity .18s ease, transform .22s cubic-bezier(.2,.8,.2,1); }
  .pop iframe { display: block; width: 100%; height: 100%; border: 0; background: transparent; color-scheme: normal; }
  @media (prefers-reduced-motion: reduce) {
    .fab, .tip, .close, .pop, .pop.show { transition: none; }
    .busy .fab::after { animation: none; opacity: .8; }
  }
</style>
<div class="wrap" part="wrap">
  <div style="position:relative">
    <button class="fab" type="button">
      <svg class="ic-bolt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M13 2 4.5 13.5H11l-1 8.5L19.5 10H13l1-8Z" fill="currentColor" fill-opacity=".18"/>
      </svg>
      <svg class="ic-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      <span class="dot"></span>
    </button>
    <button class="close" type="button">
      <svg viewBox="0 0 10 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8"/></svg>
    </button>
  </div>
  <span class="tip" role="tooltip"></span>
</div>
<div class="pop" role="dialog" aria-modal="false"></div>`;

  const wrap = shadow.querySelector('.wrap');
  const fab = shadow.querySelector('.fab');
  const close = shadow.querySelector('.close');
  const tip = shadow.querySelector('.tip');
  const pop = shadow.querySelector('.pop');

  let busy = false;
  function label() {
    tip.textContent = busy ? `${t('open')} · ${t('busy')}` : t('open');
    fab.setAttribute('aria-label', isOpen ? t('shut') : tip.textContent);
    fab.setAttribute('aria-expanded', String(isOpen));
    pop.setAttribute('aria-label', 'X Otomasyon');
    close.setAttribute('aria-label', t('hide'));
    close.title = t('hide');
  }

  // ---- konum: dikey sürükleme, sayfa yüksekliğine göre sınırlı
  let bottom = DEFAULT_BOTTOM;
  const clamp = (v) => Math.max(12, Math.min(v, window.innerHeight - 70));
  // Panel düğmenin hizasından yukarı doğru açılır; ekrana sığmazsa aşağı kayar.
  function place() {
    const b = clamp(bottom);
    wrap.style.setProperty('--xo-bottom', b + 'px');
    const h = Math.min(640, window.innerHeight - 32);
    const pb = Math.max(16, Math.min(b, window.innerHeight - h - 16));
    pop.style.setProperty('--xo-pop-h', h + 'px');
    pop.style.setProperty('--xo-pop-bottom', pb + 'px');
    pop.style.setProperty('--xo-origin', `100% ${Math.round(h - (b - pb) - 23)}px`);
  }
  window.addEventListener('resize', place);

  let drag = null;
  fab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { y: e.clientY, start: bottom, moved: false };
    fab.setPointerCapture(e.pointerId);
  });
  fab.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = drag.y - e.clientY;
    if (!drag.moved && Math.abs(dy) < 5) return;
    drag.moved = true;
    wrap.classList.add('dragging');
    bottom = clamp(drag.start + dy);
    place();
  });
  const endDrag = () => {
    if (!drag) return false;
    const moved = drag.moved;
    drag = null;
    wrap.classList.remove('dragging');
    if (moved && alive()) chrome.storage.local.set({ [POS_KEY]: { bottom: Math.round(bottom) } }).catch(() => {});
    return moved;
  };
  fab.addEventListener('pointercancel', endDrag);
  fab.addEventListener('pointerup', (e) => {
    if (endDrag()) { e.preventDefault(); return; }
    toggle();
  });
  fab.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
  });

  // ---- sayfa içi panel: ilk açılışta iframe kurulur, kapatınca gizlenir (durumu korunur)
  let isOpen = false;
  let frame = null;
  function toggle(force) {
    const next = typeof force === 'boolean' ? force : !isOpen;
    if (next === isOpen) return;
    if (next && !alive()) { kill(); return; }
    if (next && !frame) {
      frame = document.createElement('iframe');
      frame.src = chrome.runtime.getURL('sidepanel/index.html');
      frame.title = 'X Otomasyon';
      frame.setAttribute('allow', 'clipboard-write');
      pop.appendChild(frame);
    }
    isOpen = next;
    place();
    pop.classList.toggle('show', isOpen);
    wrap.classList.toggle('open', isOpen);
    label();
    if (isOpen && frame) setTimeout(() => { try { frame.focus(); } catch { /* yok say */ } }, 60);
  }

  // Dışarı tıklayınca ya da Esc ile kapanır (sayfa içinde; panelin kendi içindeki tıklamalar iframe'de kalır).
  document.addEventListener('pointerdown', (e) => {
    if (isOpen && !e.composedPath().includes(root)) toggle(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (isOpen && e.key === 'Escape') { toggle(false); fab.focus(); }
  }, true);

  close.addEventListener('click', (e) => {
    e.stopPropagation();
    try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* yok say */ }
    remove();
  });

  function remove() { gone = true; toggle(false); root.remove(); }
  function kill() { dead = true; gone = true; root.remove(); }
  function mount() { if (!gone && !root.isConnected && document.body) document.body.appendChild(root); }

  // Araç çubuğundaki eklenti simgesi: arka plan bu sekmeye "aç/kapat" der. Gizlenmiş düğme geri gelir.
  try {
    chrome.runtime.onMessage.addListener((msg, sender, respond) => {
      if (!msg || msg.type !== 'launcherToggle' || dead) return false;
      if (gone) {
        gone = false;
        try { sessionStorage.removeItem(HIDE_KEY); } catch { /* yok say */ }
      }
      mount();
      toggle(msg.open === true ? true : undefined);
      respond({ ok: true, open: isOpen });
      return false;
    });
  } catch { /* eklenti bağlamı geçersiz */ }

  // ---- görev durumu ve dil
  function applyTasks(tasks) {
    busy = Object.entries(tasks || {}).some(([id, r]) => r && r.running && TASK_PLATFORM[id] === platform);
    wrap.classList.toggle('busy', busy);
    label();
  }
  function applySettings(settings) {
    const l = settings && settings.general && settings.general.lang;
    if (l && TEXT[l]) lang = l;
    label();
  }

  async function init() {
    if (!alive()) { dead = true; return; }
    try {
      const d = await chrome.storage.local.get(['tasks', 'settings', POS_KEY]);
      if (d[POS_KEY] && isFinite(d[POS_KEY].bottom)) bottom = d[POS_KEY].bottom;
      applySettings(d.settings);
      applyTasks(d.tasks);
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== 'local') return;
        if (ch.tasks) applyTasks(ch.tasks.newValue);
        if (ch.settings) applySettings(ch.settings.newValue);
      });
    } catch { /* eklenti bağlamı geçersiz */ }
    place();
    label();
    // Tek sayfa uygulamaları gövdeyi yeniden çizebilir: düğme kaybolursa geri koy.
    mount();
    new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: false });
    setInterval(() => { if (!alive()) kill(); else mount(); }, 5000);
  }

  label();
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();
