---
description: Bir backend modülünü (CRUD uçları + zod + test) geliştirir. Kullanım: /yeni-api <modül adı ve istek>
argument-hint: <modül, örn. "cari: CRUD + ekstre ucu">
---

Şu API modülünü geliştir: $ARGUMENTS

1. Veritabanı tablosu gerekiyorsa ve yoksa önce `veritabani` alt ajanıyla şema + migration hazırlat.
2. Muhasebe kaydı üreten bir işlemse `muhasebe-uzmani`'ndan hesap kodları ve kayıt örneğini al.
3. `backend-api` alt ajanına devret: modül adı, uçlar, iş kuralları ve (varsa) muhasebe uzmanının cevabı.
4. Ortak tipler `packages/shared`'a eklendiyse web tarafında kullanılabilir olduğunu kontrol et.
5. `inceleyici` ile kontrol et, bulguları düzelttir. Dal + commit + PR; kullanıcıya PR linki ve uç listesi ver.
