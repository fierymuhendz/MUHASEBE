---
description: Yeni bir arayüz sayfası geliştirir (örnek verilerle). Kullanım: /yeni-sayfa <sayfa adı ve kısa istek>
argument-hint: <sayfa adı ve istek, örn. "Cari: liste + cari kartı formu">
---

Şu sayfayı geliştir: $ARGUMENTS

1. `docs/YOL_HARITASI.md`'de bu sayfanın adımını bul; kapsamı oradan al.
2. İşi `frontend-sayfa` alt ajanına devret. Ajana: sayfa adı, rota, istenen bölümler (liste/form/detay), gereken örnek veri ve kullanıcının ek isteklerini ver.
3. Muhasebe kuralı içeren hesaplama varsa (KDV, toplamlar, bakiye, çek durumu) önce `muhasebe-uzmani`'na kısa soru sor ve cevabı frontend ajanına ilet.
4. Ajan bitince `inceleyici` ile kontrol et; bulguları düzelttir.
5. Yol haritasında adımı ✅ yap. Dal açıp commit et ve PR aç; kullanıcıya PR linki ve 3-5 maddelik özet ver.
