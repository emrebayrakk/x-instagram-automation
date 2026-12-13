// X sayfa yapısı katmanı: x.js'in sayfada aradığı her şey burada.
//
// X, Kasım 2026'dan beri yeni bir web uygulamasına geçiyor. Yeni uygulamada data-testid
// etiketlerinin neredeyse hepsi kaldırıldı (tweet, UserCell, like/unlike, -follow/-unfollow,
// confirmationSheetConfirm, primaryColumn, AppTabBar_Profile_Link…). Geçiş ülke ülke yapıldığı
// için bazı hesaplar hâlâ eski arayüzü görüyor. Bu yüzden her yardımcı önce eski etiketi, sonra
// yeni yapıyı dener; dile bağlı metinler yalnızca son çaredir.
//
// Yeni yapının özeti (giriş yapılmamış sayfalardan ve açık kaynak projelerin örneklerinden):
// - gönderi: <article>, dış kabı div[data-navigation-stop]; alıntılanan gönderi [data-slot="embedded-tweet-frame"] içinde
// - etkileşim: [data-engagement-action="like|unlike|retweet|unretweet|reply|bookmark…"] ve içindeki <button>
// - başlık satırı: .x-middot-group (ad, @kullanıcı, zaman bağlantısı); <time> öğesi yok
// - gönderi metni: div[dir="auto"].whitespace-pre-wrap
// - onay rozeti: svg[data-icon^="icon-verified"] ya da <use href="#icon-verified…">
// - takip düğmesi: button[data-slot="xds-button"][aria-label*="@kullanıcı"]; takip ediliyorsa aria-haspopup="dialog"
// - onay pencereleri: [role="dialog"] / [role="alertdialog"], data-testid yok
(function () {
  'use strict';
  if (globalThis.XDOM) return;

  const EMBED = '[data-slot="embedded-tweet-frame"]';
  const T = (id) => `[data-testid="${id}"]`;

  // Dile bağlı yedekler (asıl kontroller yapıya göre yapılır).
  const RE = {
    reply: /(replying to|yanıt olarak|antwort an|en respuesta a|en réponse à|in risposta a)/i,
    followsYou: /(follows you|seni takip ediyor|folgt dir|te sigue|vous suit|ti segue)/i,
    social: /(reposted|retweeted|yeniden gönderdi|pinned|sabitlenmiş|sabitlendi|liked|beğendi|hat reposted|angeheftet|reposteó|fijado|a reposté|épinglé|ha repostato|fissato)/i,
    pending: /^(pending|beklemede|bekliyor|ausstehend|pendiente|en attente|in attesa)$/i,
    undoRepost: /(undo repost|undo retweet|yeniden göndermeyi geri al|geri al|rückgängig|deshacer|annuler|annulla)/i,
    quote: /(quote|alıntı|zitieren|citar|citer|cita)/i,
    // Takip düğmesinin metni (yapıdan durum okunamazsa).
    following: /^(following|takip ediliyor|takiptesin|takip etmeyi bırak|unfollow|takibi bırak|folge ich|entfolgen|siguiendo|dejar de seguir|abonné|abonnement|ne plus suivre|segui già|smetti di seguire)$/i,
    follow: /^(follow|follow back|takip et|geri takip et|folgen|zurückfolgen|seguir|seguir también|suivre|suivre en retour|segui|ricambia)$/i,
    // Onay penceresinde aranacak eylem: takibi bırakma.
    unfollow: /(unfollow|takibi bırak|takip etmeyi bırak|entfolgen|dejar de seguir|ne plus suivre|smetti di seguire)/i,
    // Hiçbir koşulda tıklanmayacak düğmeler.
    danger: /(block|engelle|report|bildir|şikayet|mute|sessize|blockieren|melden|stummschalten|bloquear|denunciar|silenciar|bloquer|signaler|masquer|blocca|segnala|silenzia|delete|sil\b|löschen|eliminar|supprimer|elimina)/i
  };
  const AD_LABELS = new Set(['ad', 'promoted', 'reklam', 'sponsorlu', 'anzeige', 'gesponsert', 'anuncio',
    'promocionado', 'publicité', 'sponsorisé', 'annuncio', 'sponsorizzato']);
  const HANDLE_HREF = /^\/([A-Za-z0-9_]{1,15})$/;
  const SNOWFLAKE_EPOCH = 1288834974657;

  const isNew = () => document.documentElement.hasAttribute('data-app-version') ||
    (!document.querySelector(T('primaryColumn')) && !!document.querySelector('[data-engagement-action], [data-slot^="xds-"]'));

  // Ana sütun: eski arayüzde primaryColumn, yenisinde <main>. Sağ sütundaki öneriler dışarıda kalır.
  // İkisi de yoksa sayfanın gövdesi (yan sütun ayrıca dışarıda bırakılır).
  const primary = () => document.querySelector(T('primaryColumn')) || document.querySelector('main, [role="main"]') || document.body;
  const SIDE = 'aside, [role="complementary"], [data-testid="sidebarColumn"], nav, header, [role="navigation"], [role="banner"]';
  const inSide = (el) => !!el.closest(SIDE);
  const inPrimary = (el) => {
    const p = primary();
    return !!(p && p.contains(el)) && !inSide(el);
  };

  // Bir öğe gerçekten bu gönderiye mi ait (alıntılanan gönderiye ya da iç içe başka bir article'a değil)?
  const ownedBy = (el, art) => el.closest('article') === art && !(el.closest(EMBED) && !art.closest(EMBED));
  const own = (art, sel) => [...art.querySelectorAll(sel)].filter((el) => ownedBy(el, art));
  const ownOne = (art, sel) => own(art, sel)[0] || null;

  // ------------------------------------------------------------------ gönderiler

  const TWEET_NEW = `article:not(article article):not(${EMBED} *):has([data-engagement-action])`;

  function tweets() {
    const legacy = document.querySelectorAll(`article${T('tweet')}`);
    if (legacy.length) return [...legacy];
    const p = primary();
    return p ? [...p.querySelectorAll(TWEET_NEW)].filter((a) => !inSide(a)) : [];
  }

  function tweetText(art) {
    return ownOne(art, T('tweetText')) || ownOne(art, 'div[dir="auto"].whitespace-pre-wrap') ||
      ownOne(art, '[lang][dir="auto"]');
  }

  // Ad, @kullanıcı ve zamanı tutan başlık bölgesi.
  const nameArea = (art) => ownOne(art, `${T('User-Name')}, .x-middot-group`);

  // Gönderinin kendi zaman bağlantısı (reklamlarda yoktur).
  function timeLink(art) {
    const t = ownOne(art, 'time');
    if (t) return t.closest('a') || t;
    return ownOne(art, 'a[data-base-ui-tooltip-trigger][href*="/status/"]');
  }

  // Gönderi kimliği zamanı da taşır (Snowflake): <time> yoksa tarih buradan çıkar.
  function idTime(id) {
    try { return Number(BigInt(id) >> 22n) + SNOWFLAKE_EPOCH; } catch { return NaN; }
  }

  function statusOf(href) {
    const m = String(href || '').match(/^(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com)?\/([^/?#]+)\/status\/(\d+)/);
    return m ? { author: m[1], id: m[2] } : null;
  }

  function permalink(art) {
    const tl = timeLink(art);
    const fromTime = tl && statusOf(tl.getAttribute('href'));
    if (fromTime) return fromTime;
    const wrap = art.closest('[data-href]');
    const fromWrap = wrap && !wrap.closest(EMBED) && statusOf(wrap.getAttribute('data-href'));
    if (fromWrap) return fromWrap;
    for (const a of own(art, 'a[href*="/status/"]')) {
      const s = statusOf(a.getAttribute('href'));
      if (s) return s;
    }
    return null;
  }

  // Etkileşim düğmesi ve durumu. act: 'like' | 'retweet' | 'bookmark'.
  const ON_OF = { like: 'unlike', retweet: 'unretweet', bookmark: 'removeBookmark' };
  function action(art, act) {
    const on = ON_OF[act];
    let btn = ownOne(art, `button${T(act)}, button${T(on)}`);
    let state = btn ? btn.getAttribute('data-testid') : '';
    if (!btn) {
      const wrap = ownOne(art, `[data-engagement-action="${act}"], [data-engagement-action="${on}"]`);
      if (!wrap) return null;
      btn = wrap.matches('button, [role="button"]') ? wrap : wrap.querySelector('button, [role="button"]') || wrap;
      state = wrap.getAttribute('data-engagement-action');
    }
    const pressed = btn.getAttribute('aria-pressed');
    return { btn, on: state === on || pressed === 'true' };
  }

  // "X yeniden gönderdi", "Sabitlenmiş", "X beğendi" gibi akış önerisi satırı.
  function hasSocialContext(art) {
    if (ownOne(art, T('socialContext'))) return true;
    const head = nameArea(art);
    for (const ic of own(art, 'svg[data-icon], svg use[href^="#icon-"]')) {
      if (ic.closest('[data-engagement-action], button, [role="group"]')) continue;
      const name = (ic.getAttribute('data-icon') || ic.getAttribute('href') || '').toLowerCase();
      if (!/(repost|retweet|pin|heart|like|sparkle|topic|community)/.test(name)) continue;
      // Bağlam satırı başlıktan önce gelir.
      if (!head || (head.compareDocumentPosition(ic) & Node.DOCUMENT_POSITION_PRECEDING)) return true;
    }
    return false;
  }

  // Gönderi metninden önceki kısım (ad, tarih, "yanıt olarak" satırı); gövdedeki kelimeler yanıltmasın.
  function headText(art) {
    const full = art.innerText || '';
    const body = tweetText(art);
    const start = body ? (body.innerText || '').trim().slice(0, 40) : '';
    const at = start ? full.indexOf(start) : -1;
    return (at >= 0 ? full.slice(0, at) : full).slice(0, 220);
  }

  function isReply(art) {
    const skip = `${T('User-Name')}, ${T('tweetText')}, .x-middot-group, div.whitespace-pre-wrap, ${EMBED}`;
    for (const a of own(art, 'a[href^="/"]')) {
      if (!(a.textContent || '').trim().startsWith('@')) continue;
      if (a.closest(skip)) continue;
      return true; // "@kişi adlı kullanıcıya yanıt olarak" satırı
    }
    return RE.reply.test(headText(art));
  }

  function isPromoted(art) {
    if (!timeLink(art)) return true; // reklamlarda zaman yerine "Reklam" etiketi olur
    const body = tweetText(art);
    for (const sp of own(art, 'span')) {
      if (sp.children.length || (body && body.contains(sp))) continue;
      const t = (sp.textContent || '').toLowerCase().trim();
      if (t.length <= 14 && AD_LABELS.has(t)) return true;
    }
    return false;
  }

  const isDefaultAvatar = (img) => (img ? /default_profile/.test(img.getAttribute('src') || '') : null);

  function tweetAvatar(art) {
    return ownOne(art, `${T('Tweet-User-Avatar')} img`) ||
      ownOne(art, '[data-post-avatar] img, .x-avatar img, a img[alt^="@"]');
  }

  const VERIFIED = `${T('icon-verified')}, svg[data-icon^="icon-verified"], svg:has(> use[href^="#icon-verified"]), [aria-label="Verified account"], [aria-label="Onaylı hesap"]`;
  const LOCK = `${T('icon-lock')}, svg[data-icon*="lock"], svg:has(> use[href*="lock"]), [aria-label="Protected account"], [aria-label="Korunan hesap"]`;

  function tweetInfo(art) {
    const link = permalink(art);
    const tl = timeLink(art);
    const time = tl ? (tl.matches('time') ? tl : tl.querySelector('time')) : null;
    const body = tweetText(art);
    const head = nameArea(art);
    const like = action(art, 'like');
    let at = time ? Date.parse(time.getAttribute('datetime') || '') : NaN;
    if (!isFinite(at) && link) at = idTime(link.id);
    return {
      id: link ? link.id : '',
      author: link ? link.author : '',
      at,
      text: body ? body.innerText || '' : '',
      lang: body ? body.getAttribute('lang') || '' : '',
      social: hasSocialContext(art), // yeniden gönderi, sabitlenmiş ya da "X beğendi" gibi akış önerisi
      reply: isReply(art),
      promoted: isPromoted(art),
      likeable: !!(like && !like.on),
      noPhoto: isDefaultAvatar(tweetAvatar(art)),
      verified: !!(head && head.querySelector(VERIFIED))
    };
  }

  // ------------------------------------------------------------------ kullanıcı satırları

  // Bir satırın takip düğmesi. Eski: <id>-follow / -unfollow / -cancel. Yeni: aria-label "… @kullanıcı".
  function followControl(cell) {
    const legacy = cell.querySelector(`button[data-testid$="-follow"], button[data-testid$="-unfollow"], button[data-testid$="-cancel"]`);
    if (legacy) {
      const id = legacy.getAttribute('data-testid') || '';
      return { btn: legacy, state: id.endsWith('-unfollow') ? 'following' : id.endsWith('-cancel') ? 'pending' : 'none' };
    }
    const btn = followButton(cell);
    if (!btn) return null;
    const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (RE.pending.test(label)) return { btn, state: 'pending' };
    if (btn.getAttribute('aria-haspopup') === 'dialog' || btn.getAttribute('aria-pressed') === 'true' || RE.following.test(label)) {
      return { btn, state: 'following' };
    }
    return { btn, state: 'none' };
  }

  // Yeni arayüzde takip düğmesi: önce bilinen yapı, sonra aria-label'ı "@kullanıcı" ile biten ya da
  // metni takip/takipte olan düğme. Avatar ya da profil kartı açan düğmeler (içinde resim olan) sayılmaz.
  const LABEL_HANDLE = /@[A-Za-z0-9_]{1,15}\s*$/;
  const KNOWN_FOLLOW = 'button[data-slot="xds-button"][aria-label*="@"], span.inline-grid > button[aria-label*="@"]';
  const noHandle = (t) => String(t || '').replace(/@[A-Za-z0-9_]{1,15}/g, ' ');
  const isDanger = (el) => RE.danger.test(noHandle(el.getAttribute('aria-label'))) || RE.danger.test(noHandle(el.textContent));
  function isFollowButton(b) {
    if (!b.matches('button, [role="button"]')) return false;
    if (b.matches(KNOWN_FOLLOW)) return true;
    if (b.querySelector('img, video') || isDanger(b)) return false;
    const label = (b.getAttribute('aria-label') || '').trim();
    const text = (b.textContent || '').replace(/\s+/g, ' ').trim();
    // Metni tam olarak "Takip et" / "Takip ediliyor" olan düğme, satırın tamamı bağlantı olsa bile sayılır.
    if (RE.follow.test(text) || RE.following.test(text) || RE.pending.test(text)) return true;
    return !b.closest('a[href]') && LABEL_HANDLE.test(label) && !!text && text.length <= 30;
  }
  function followButton(root) {
    return root.querySelector(KNOWN_FOLLOW) ||
      [...root.querySelectorAll('button, [role="button"]')].find(isFollowButton) || null;
  }

  // Liste satırları: eski arayüzde UserCell, yenisinde ana sütundaki <li> (içinde gönderi olmayan,
  // bir profil bağlantısı ve takip düğmesi ya da avatar taşıyan).
  function cells() {
    const legacy = [...document.querySelectorAll(T('UserCell'))].filter(inPrimary);
    if (legacy.length) return legacy;
    const p = primary();
    if (!p) return [];
    const items = [...p.querySelectorAll('li, [role="listitem"]')].filter((li) => {
      if (li.querySelector('article, li') || li.closest(EMBED) || inSide(li)) return false;
      if (!cellHandle(li)) return false;
      return !!(followControl(li) || li.querySelector('.x-avatar, img[alt^="@"], img[src*="profile_images"], img[src*="default_profile"]'));
    });
    return items.length ? items : rowsFromButtons(p);
  }

  const handleLinks = (el) => [...el.querySelectorAll('a[href^="/"], [data-href^="/"]')]
    .filter((a) => HANDLE_HREF.test(a.getAttribute('href') || a.getAttribute('data-href') || ''));

  // Satırdaki kullanıcı adı: profil bağlantısı, satırın kendi data-href'i, takip düğmesinin
  // aria-label'ı ("Takip et @x") ya da metindeki ilk @kullanıcı.
  function cellHandle(cell) {
    for (const el of [cell, ...handleLinks(cell)]) {
      const m = (el.getAttribute('href') || el.getAttribute('data-href') || '').match(HANDLE_HREF);
      if (m) return m[1];
    }
    const fb = followButton(cell);
    const lm = fb && (fb.getAttribute('aria-label') || '').match(/@([A-Za-z0-9_]{1,15})\s*$/);
    if (lm) return lm[1];
    const tm = (cell.textContent || '').match(/@([A-Za-z0-9_]{1,15})/);
    return tm ? tm[1] : '';
  }

  // Satırlar <li> değilse: her takip düğmesinden yukarı çık; tek bir takip düğmesi ve bir profil
  // bağlantısı taşıyan en geniş kap o kişinin satırıdır.
  function rowsFromButtons(p) {
    const out = [];
    const seen = new Set();
    for (const b of p.querySelectorAll('button, [role="button"]')) {
      if (inSide(b) || b.closest('article') || !isFollowButton(b)) continue;
      let row = null;
      for (let el = b.parentElement; el && el !== p; el = el.parentElement) {
        if (el.querySelector('article')) break;
        if ([...el.querySelectorAll('button, [role="button"]')].filter(isFollowButton).length > 1) break;
        if (cellHandle(el)) row = el;
      }
      if (row && !seen.has(row)) { seen.add(row); out.push(row); }
    }
    return out;
  }

  function extractBio(cell, handle) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll(`button, ${T('userFollowIndicator')}, svg, img`).forEach((n) => n.remove());
    const ownHref = '/' + handle.toLowerCase();
    clone.querySelectorAll('a[href]').forEach((a) => {
      if ((a.getAttribute('href') || '').toLowerCase() === ownHref) a.remove();
    });
    return (clone.textContent || '').replace(/\s+/g, ' ').replace(RE.followsYou, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseCell(cell) {
    const handle = cellHandle(cell);
    const text = cell.innerText || '';
    const first = text.split('\n').map((x) => x.trim()).filter(Boolean)[0] || '';
    const name = handle ? first.replace('@' + handle, '').trim() : first;
    const avatar = cell.querySelector('[data-testid^="UserAvatar-Container"] img') ||
      cell.querySelector('.x-avatar img, img[alt^="@"], img[src*="profile_images"], img[src*="default_profile"]');
    const fc = followControl(cell);
    return {
      handle,
      name,
      bio: handle ? extractBio(cell, handle) : '',
      followsYou: !!cell.querySelector(T('userFollowIndicator')) || RE.followsYou.test(text),
      verified: !!cell.querySelector(VERIFIED),
      protected: !!cell.querySelector(LOCK),
      noPhoto: isDefaultAvatar(avatar),
      canFollow: !!(fc && fc.state === 'none'),
      canUnfollow: !!(fc && fc.state === 'following'),
      pending: !!(fc && fc.state === 'pending')
    };
  }

  // ------------------------------------------------------------------ pencereler ve menüler

  const dialogs = () => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')];
  const snapshotDialogs = () => new Set(dialogs());

  // Onay penceresindeki eylem düğmesi. Eski: confirmationSheetConfirm. Yeni: düğmenin metni pencere
  // başlığında geçer ("@x takibi bırakılsın mı?" → "Takibi bırak"); İptal geçmez. Bulunamazsa son düğme.
  // want verilirse (ör. RE.unfollow) önce metni ona uyan düğme seçilir. Engelle, sessize al, bildir
  // ya da sil gibi düğmeler hiçbir zaman seçilmez; emin olunamazsa null döner ve görev durur.
  function confirmButton(ignore, want) {
    const legacy = document.querySelector(T('confirmationSheetConfirm'));
    if (legacy) return legacy;
    const open = dialogs().filter((d) => !(ignore && ignore.has(d)));
    const dlg = open[open.length - 1];
    if (!dlg) return null;
    const heading = (dlg.querySelector('h1, h2, h3, [role="heading"]') || {}).textContent || '';
    const h = heading.trim().toLowerCase();
    const buttons = [...dlg.querySelectorAll('button, [role="button"], [role="menuitem"]')].filter((b) => {
      const t = (b.textContent || '').trim();
      return t && !isDanger(b);
    });
    if (!buttons.length) return null;
    if (want) {
      const hit = buttons.find((b) => want.test((b.textContent || '').trim()));
      if (hit) return hit;
    }
    const words = (s) => s.toLowerCase().split(/[\s?!.,]+/).filter((w) => w.length > 2);
    const byHeading = h && buttons.find((b) => {
      const t = (b.textContent || '').trim().toLowerCase();
      return h.includes(t) || words(t).some((w) => h.includes(w));
    });
    // Son çare yalnızca iki düğmeli basit onay penceresi (biri İptal).
    return byHeading || (buttons.length === 2 && !want ? buttons[1] : null);
  }

  // Yeniden gönderi menüsündeki "geri al" seçeneği. Eski: unretweetConfirm. Yeni: menuitem.
  function undoRepostItem() {
    const legacy = document.querySelector(T('unretweetConfirm'));
    if (legacy) return legacy;
    const items = [...document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menuitem"]')];
    if (!items.length) return null;
    return items.find((i) => RE.undoRepost.test(i.textContent || '')) ||
      items.find((i) => !RE.quote.test(i.textContent || '')) || null;
  }

  // ------------------------------------------------------------------ hesap

  const handleOf = (s) => String(s || '').trim().replace(/^@/, '')
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').split(/[/?#\s]/)[0];

  // Önce profil bağlantısı, sonra hesap değiştirici düğmesindeki @kullanıcı.
  function detectUsername() {
    const legacy = document.querySelector(`a${T('AppTabBar_Profile_Link')}`);
    if (legacy) return handleOf((legacy.getAttribute('href') || '').slice(1));
    const navProfile = document.querySelector('nav a:has(svg[data-icon="icon-person"]), nav a:has(use[href="#icon-person"])');
    const m = navProfile && (navProfile.getAttribute('href') || '').match(HANDLE_HREF);
    if (m) return m[1];
    const sw = document.querySelector(`${T('SideNav_AccountSwitcher_Button')}, header button:has(.x-avatar), nav ~ * button:has(.x-avatar)`);
    for (const s of sw ? sw.querySelectorAll('span, div') : []) {
      if (s.children.length) continue;
      const t = (s.textContent || '').trim();
      if (/^@[A-Za-z0-9_]{1,15}$/.test(t)) return handleOf(t);
    }
    return '';
  }

  const looksSignedIn = () => !!document.querySelector(
    `${T('AppTabBar_Home_Link')}, ${T('SideNav_NewTweet_Button')}, ${T('SideNav_AccountSwitcher_Button')}`) ||
    (isNew() && !document.querySelector('a[href*="mode=login"], a[href^="/login"], a[href*="/i/flow/login"]') &&
      !!document.querySelector('nav a[href="/home"]'));

  const emptyState = () => document.querySelector(`${T('emptyState')}`);
  const listReady = () => cells()[0] || emptyState();

  // Ana sütundaki sekmeler (Sana özel / Takip edilenler).
  const feedTabs = () => {
    const p = primary();
    return p ? [...p.querySelectorAll('[role="tablist"] [role="tab"]')] : [];
  };

  // Panel kaydına yazılan kısa durum: hangi arayüz, sayfada ne bulundu.
  function diag() {
    const p = primary();
    return {
      ui: isNew() ? 'new' : document.querySelector(T('primaryColumn')) ? 'legacy' : '?',
      v: document.documentElement.getAttribute('data-app-version') || '-',
      col: p === document.body ? 'body' : p.matches(T('primaryColumn')) ? 'primaryColumn' : p.tagName.toLowerCase(),
      tweets: tweets().length,
      cells: cells().length,
      me: detectUsername() || '-'
    };
  }

  globalThis.XDOM = {
    diag, RE, isNew, primary, tweets, tweetText, tweetInfo, action, timeLink, permalink, idTime,
    cells, parseCell, followControl, confirmButton, snapshotDialogs, undoRepostItem,
    detectUsername, looksSignedIn, emptyState, listReady, feedTabs, handleOf, isDefaultAvatar
  };
})();
