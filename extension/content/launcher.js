// X ve Instagram sayfalarının sağ altındaki yüzen düğme: tıklayınca eklenti panelini açar.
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
  const POS_KEY = 'launcherPos';
  const TASK_PLATFORM = { xLike: 'x', xUnfollow: 'x', xFollow: 'x', xClean: 'x', igFollow: 'ig', igScan: 'ig', igUnfollow: 'ig' };

  const TEXT = {
    tr: { open: 'X Otomasyon panelini aç', busy: 'Görev çalışıyor', hide: 'Bu sekmede gizle', fail: 'Panel açılamadı. Araç çubuğundaki eklenti simgesine tıkla.' },
    en: { open: 'Open the X Otomasyon panel', busy: 'A task is running', hide: 'Hide on this tab', fail: "Couldn't open the panel. Click the extension icon in the toolbar." },
    de: { open: 'X Otomasyon-Panel öffnen', busy: 'Eine Aufgabe läuft', hide: 'In diesem Tab ausblenden', fail: 'Panel konnte nicht geöffnet werden. Klicke auf das Erweiterungssymbol.' },
    es: { open: 'Abrir el panel de X Otomasyon', busy: 'Hay una tarea en curso', hide: 'Ocultar en esta pestaña', fail: 'No se pudo abrir el panel. Pulsa el icono de la extensión.' },
    fr: { open: 'Ouvrir le panneau X Otomasyon', busy: 'Une tâche est en cours', hide: 'Masquer dans cet onglet', fail: "Impossible d'ouvrir le panneau. Clique sur l'icône de l'extension." },
    it: { open: 'Apri il pannello X Otomasyon', busy: "Un'attività è in corso", hide: 'Nascondi in questa scheda', fail: "Impossibile aprire il pannello. Fai clic sull'icona dell'estensione." }
  };
  let lang = 'tr';
  const t = (k) => (TEXT[lang] || TEXT.en)[k];

  try { if (sessionStorage.getItem(HIDE_KEY) === '1') return; } catch { /* yok say */ }

  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };

  const root = document.createElement('div');
  root.id = 'xo-launcher-root';
  root.style.cssText = 'all: initial; position: fixed; z-index: 2147483000; right: 0; bottom: 0; width: 0; height: 0;';
  const shadow = root.attachShadow({ mode: 'closed' });

  shadow.innerHTML = `
<style>
  :host { all: initial; }
  .wrap {
    position: fixed; right: 20px; bottom: var(--xo-bottom, 24px);
    display: flex; align-items: center; gap: 8px; flex-direction: row-reverse;
    font: 500 13px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased; user-select: none; touch-action: none;
  }
  .fab {
    position: relative; width: 52px; height: 52px; border-radius: 18px; border: 0; padding: 0; cursor: pointer;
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
  .fab svg { width: 24px; height: 24px; filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
  .dot {
    position: absolute; top: -3px; right: -3px; width: 13px; height: 13px; border-radius: 50%;
    background: #22c55e; box-shadow: 0 0 0 2.5px #0b0b10; display: none;
  }
  .busy .dot { display: block; }
  .busy .fab::after {
    content: ""; position: absolute; inset: -4px; border-radius: 21px; border: 2px solid rgba(34,197,94,.75);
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
  .dragging .tip { opacity: 0; }
  @media (prefers-reduced-motion: reduce) {
    .fab, .tip, .close { transition: none; }
    .busy .fab::after { animation: none; opacity: .8; }
  }
</style>
<div class="wrap" part="wrap">
  <div style="position:relative">
    <button class="fab" type="button">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M13 2 4.5 13.5H11l-1 8.5L19.5 10H13l1-8Z" fill="currentColor" fill-opacity=".18"/>
      </svg>
      <span class="dot"></span>
    </button>
    <button class="close" type="button">
      <svg viewBox="0 0 10 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8"/></svg>
    </button>
  </div>
  <span class="tip" role="tooltip"></span>
</div>`;

  const wrap = shadow.querySelector('.wrap');
  const fab = shadow.querySelector('.fab');
  const close = shadow.querySelector('.close');
  const tip = shadow.querySelector('.tip');

  let busy = false;
  function label() {
    tip.textContent = busy ? `${t('open')} · ${t('busy')}` : t('open');
    fab.setAttribute('aria-label', tip.textContent);
    close.setAttribute('aria-label', t('hide'));
    close.title = t('hide');
  }

  // ---- konum: dikey sürükleme, sayfa yüksekliğine göre sınırlı
  let bottom = 24;
  const clamp = (v) => Math.max(12, Math.min(v, window.innerHeight - 76));
  const place = () => wrap.style.setProperty('--xo-bottom', clamp(bottom) + 'px');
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
    openPanel();
  });
  fab.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel(); }
  });

  // Panel, tıklamanın kullanıcı hareketi sayılması için arka planda hemen (beklemeden) açılır.
  function openPanel() {
    if (!alive()) { remove(); return; }
    try {
      chrome.runtime.sendMessage({ type: 'openPanel' }, (r) => {
        if (chrome.runtime.lastError || !r || !r.ok) flash(t('fail'));
      });
    } catch { remove(); }
  }

  let flashTimer = 0;
  function flash(text) {
    tip.textContent = text;
    tip.style.opacity = '1';
    tip.style.transform = 'none';
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { tip.style.opacity = ''; tip.style.transform = ''; label(); }, 4000);
  }

  close.addEventListener('click', (e) => {
    e.stopPropagation();
    try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* yok say */ }
    remove();
  });

  let gone = false;
  function remove() { gone = true; root.remove(); }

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
    if (!alive()) return;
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
    const mount = () => { if (!gone && !root.isConnected && document.body) document.body.appendChild(root); };
    mount();
    new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: false });
    setInterval(() => { if (!alive()) remove(); else mount(); }, 5000);
  }

  label();
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();
