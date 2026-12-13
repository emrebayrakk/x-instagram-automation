// Panelden dosya indirme (plan dışa aktarma, kayıt, CSV).
// Panel artık X ya da Instagram sayfasının içinde bir iframe'de de açılıyor. Chrome, başka bir sitenin
// içindeki çerçeveden <a download> ile başlatılan indirmeyi engelleyebiliyor. Bu yüzden önce eklentinin
// kendi indirme API'si kullanılır; yoksa ya da hata verirse <a download> yöntemine düşülür.
(function (g) {
  'use strict';

  function anchor(url, name) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  // Dosya adı Windows'ta da geçerli olsun (chrome.downloads geçersiz adı reddeder).
  const safeName = (name) => String(name || 'dosya').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 120) || 'dosya';

  async function download(name, text, type) {
    const file = safeName(name);
    const url = URL.createObjectURL(new Blob([text], { type }));
    const done = (ms) => setTimeout(() => URL.revokeObjectURL(url), ms);
    const api = g.chrome && g.chrome.downloads && g.chrome.downloads.download;
    if (api) {
      try {
        await g.chrome.downloads.download({ url, filename: file, saveAs: false, conflictAction: 'uniquify' });
        done(60000);
        return 'api';
      } catch { /* eski yönteme düş */ }
    }
    anchor(url, file);
    done(2000);
    return 'anchor';
  }

  g.xoDownload = download;
})(globalThis);
