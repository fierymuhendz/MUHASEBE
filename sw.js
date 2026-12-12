/*
 * Muhasebe hizmet çalışanı (service worker): ana ekrana eklenen uygulamanın hızlı açılması, bağlantı yokken
 * uygulama kabuğunun açılması ve bildirime dokununca ilgili sayfanın açılması.
 *
 * VERİ GÜVENLİĞİ: Yalnızca uygulamanın kendi dosyalarını (HTML, derlenmiş JS/CSS, simgeler) önbelleğe alır.
 * localStorage, IndexedDB ve bulut (Supabase, başka alan adı) isteklerine hiç dokunmaz; GET dışındaki
 * istekler ve başka alan adları olduğu gibi ağa gider. Önbellek silinse bile veri kaybı olmaz.
 */
// Derlemede (vite.config.ts → swEklentisi) doldurulur: sürüm = derleme özeti, VARLIKLAR = önceden indirilecek dosyalar.
// Her derlemede dosya değiştiği için tarayıcı yeni sürümü kendiliğinden kurar.
const SURUM = "500b31abce2c";
const VARLIKLAR = ["assets/AyarlarPage-lIoWPxdM.js","assets/AyarlaraDon-swen575s.js","assets/BankaPage-DbUn0U2D.js","assets/Bildirim-GdCDl-DJ.js","assets/BosDurum-DZNfyu4X.js","assets/CariKartPage-CYb-1rEo.js","assets/CariListPage-BE80r5IH.js","assets/CariSekmeleri-DB-P_D6a.js","assets/CekPage-XslHxeUF.js","assets/FaturaDetayPage-2eegY0KF.js","assets/FaturaListPage-DTwUQDkH.js","assets/HesapPage-TvAW1JHZ.js","assets/KasaPage-B7Mv_O4f.js","assets/KullanicilarPage-CmSQ16Xt.js","assets/Modal-CCe0N_-X.js","assets/RaporlarPage-UavvCTic.js","assets/SonSilinenlerPage-BychDBwd.js","assets/StokHareketTablosu-CGZbLwNl.js","assets/StokKartPage-w_zoNw5C.js","assets/StokPage-BRWDksDj.js","assets/TarihInput-DuaFk1DQ.js","assets/VadeTakipPage-DJWpAJ1J.js","assets/YeniIslemPaneli-81k7jWuf.js","assets/Yukleniyor-BDgtfYy9.js","assets/ZirveAktarPage-BdDTUUXR.js","assets/belgeDeposu-MRwXwtHy.js","assets/cariStore-BaB5snDe.js","assets/cekUi-i5UTw7zi.js","assets/defineProperty-D36W847_.js","assets/form-h4OHba-7.js","assets/index-BORdi14B.css","assets/index-jsVLYcqr.js","assets/inter-cyrillic-ext-wght-normal-BOeWTOD4.woff2","assets/inter-cyrillic-wght-normal-DqGufNeO.woff2","assets/inter-greek-ext-wght-normal-DlzME5K_.woff2","assets/inter-greek-wght-normal-CkhJZR-_.woff2","assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2","assets/inter-latin-wght-normal-Dx4kXJAl.woff2","assets/inter-vietnamese-wght-normal-CBcvBZtf.woff2","assets/react-BGBFKJq-.js","assets/rolldown-runtime-Dl_DZoUm.js","assets/supabase-Ds0mv5wk.js","assets/tiklanabilirSatir-DoSdpb2u.js","assets/useIslemKisayollari-1NZmAutC.js","assets/yeniParam-4cu2sdRI.js"];
const KABUK = `muhasebe-kabuk-${SURUM}`;
// Derlenmiş dosyalar adlarında içerik özeti taşır (değişmez); sürümler arası korunur ki açık eski sekme
// sonradan yüklediği parçaları bulabilsin. En fazla VARLIK_SINIR dosya tutulur (en eskiler silinir).
const VARLIK = 'muhasebe-varlik';
const VARLIK_SINIR = 400;

const KAPSAM = new URL(self.registration.scope);

/** Başarılı ve HTML olmayan yanıt: tek sayfa yedeği yapan sunucular eksik dosya yerine index.html döndürebilir; o önbelleğe yazılmaz. */
const jsYaniti = (y) => y.ok && !(y.headers.get('content-type') || '').includes('text/html');

/** Önbelleğe yazma hatası (kota dolu vb.) yanıtı asla bozmasın. */
async function sakla(ad, anahtar, yanit) {
  try {
    await (await caches.open(ad)).put(anahtar, yanit);
  } catch {
    /* kota dolu: önbelleksiz devam */
  }
}
const INDEX = new URL('./', KAPSAM).href;

/** Kurulumda uygulama kabuğu ve tüm sayfa dosyaları indirilir: hiç açılmamış sayfa da bağlantısız açılır. */
self.addEventListener('install', (e) => {
  e.waitUntil(
    Promise.all([
      caches
        .open(KABUK)
        .then((c) => c.add(new Request(INDEX, { cache: 'reload' })))
        .catch(() => {}),
      caches.open(VARLIK).then(async (c) => {
        for (const yol of VARLIKLAR) {
          const url = new URL(yol, KAPSAM).href;
          if (await c.match(url, { ignoreVary: true })) continue;
          try {
            const y = await fetch(url);
            if (jsYaniti(y)) await c.put(url, y);
          } catch {
            /* bağlantı koparsa sonraki açılışta istenince alınır */
          }
        }
      }),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((adlar) => Promise.all(adlar.filter((a) => a.startsWith('muhasebe-kabuk-') && a !== KABUK).map((a) => caches.delete(a))))
      .then(varlikSinirla)
      .then(() => self.clients.claim()),
  );
});

async function varlikSinirla() {
  const c = await caches.open(VARLIK);
  const anahtarlar = await c.keys();
  const guncel = new Set(VARLIKLAR.map((y) => new URL(y, KAPSAM).href));
  // En eskiden başlayarak, bu sürümün dosyalarına dokunmadan sınırın altına in.
  let fazla = anahtarlar.length - VARLIK_SINIR;
  for (const k of anahtarlar) {
    if (fazla <= 0) break;
    if (guncel.has(k.url)) continue;
    await c.delete(k);
    fazla--;
  }
}

/** Sayfa açılışı: önce ağ (her zaman en yeni sürüm), bağlantı yoksa son kaydedilen uygulama kabuğu. */
async function sayfa(istek, olay) {
  try {
    const yanit = await fetch(istek);
    // GitHub Pages derin bağlantılarda 404.html (aynı uygulama) döner; yalnızca kök sayfa kabuk olarak saklanır.
    if (yanit.ok && new URL(istek.url).href === INDEX) olay.waitUntil(sakla(KABUK, INDEX, yanit.clone()));
    return yanit;
  } catch {
    const kayitli = await caches.match(INDEX, { cacheName: KABUK, ignoreVary: true });
    if (kayitli) return kayitli;
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Muhasebe</title>' +
        '<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#334155;text-align:center">' +
        '<div><p style="font-size:18px;font-weight:600">İnternet bağlantısı yok</p><p>Bağlantı gelince sayfayı yenileyin.</p></div>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/** Derlenmiş dosyalar: önce önbellek (değişmezler), yoksa ağdan alıp sakla. */
async function varlik(istek, olay) {
  // ignoreVary: modül içe aktarmaları Origin başlığı gönderir; sunucunun Vary başlığı yüzünden kayıt kaçmasın.
  const kayitli = await caches.match(istek.url, { cacheName: VARLIK, ignoreVary: true });
  if (kayitli) return kayitli;
  const yanit = await fetch(istek);
  if (jsYaniti(yanit)) olay.waitUntil(sakla(VARLIK, istek.url, yanit.clone()).then(varlikSinirla));
  return yanit;
}

/** Simge, açılış ekranı, uygulama tanımı: önbellekten hemen, arkada güncelle. */
async function gorsel(istek, olay) {
  const kayitli = await caches.match(istek.url, { cacheName: KABUK, ignoreVary: true });
  const ag = fetch(istek)
    .then((y) => {
      if (jsYaniti(y)) olay.waitUntil(sakla(KABUK, istek.url, y.clone()));
      return y;
    })
    .catch(() => kayitli);
  return kayitli || ag;
}

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  if (istek.method !== 'GET') return;
  const url = new URL(istek.url);
  // Başka alan adları (bulut veritabanı, yazı tipleri vb.) ve kapsam dışı yollar: hiç karışma.
  if (url.origin !== KAPSAM.origin || !url.pathname.startsWith(KAPSAM.pathname)) return;
  const yol = url.pathname.slice(KAPSAM.pathname.length);
  // araclar/ (Zirve bilgisayarına indirilen dosyalar) ve /api uygulama değildir: hep doğrudan ağ.
  if (yol.startsWith('araclar/') || yol.startsWith('api/')) return;
  if (istek.mode === 'navigate') return e.respondWith(sayfa(istek, e));
  if (yol.startsWith('assets/')) return e.respondWith(varlik(istek, e));
  if (yol.startsWith('icons/') || yol.startsWith('splash/') || yol === 'manifest.webmanifest') return e.respondWith(gorsel(istek, e));
  // Diğer her şey (ör. araclar/ indirmeleri, /api): doğrudan ağ.
});

/** Bildirime dokununca: açık uygulama penceresi varsa ona geç ve sayfayı aç, yoksa yeni pencere aç. */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hedef = new URL((e.notification.data && e.notification.data.url) || './', KAPSAM).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pencereler) => {
      const pencere = pencereler.find((p) => p.url.startsWith(KAPSAM.href));
      if (pencere) {
        pencere.postMessage({ tur: 'git', url: hedef });
        return pencere.focus();
      }
      return self.clients.openWindow(hedef);
    }),
  );
});
