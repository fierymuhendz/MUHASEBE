"""
Zirve veritabanı dökümü: Zirve'nin yıllık SQL Server veritabanından (ör. 2025T.MDF) siteye
aktarılacak tabloları tek bir .json.gz dosyasına yazar. Site bu dosyayı "Zirve'den Aktar"
ekranında okur ve seçili çalışma yılına aktarır (apps/web/src/data/zirveVeritabani.ts).

Kullanım (veritabanı bir SQL Server'a bağlıyken):
    pip install pymssql
    python dokum.py --sunucu localhost --kullanici sa --sifre ... --veritabani z2025 --yil 2025 --cikti 2025.json.gz

Tutarlar Zirve'deki gibi TL (ondalıklı) yazılır; kuruşa çevirme sitede yapılır.
"""
import argparse, datetime, decimal, gzip, json
import pymssql

TABLOLAR = {
    'cariler': "SELECT REF, CRK, STA, VERGINO, VERGID, TEL, AKTEL, CEP, CEPALAN, ADRES1, ADRES2, SEMT, SEHIR, ALICIORSATICI, GORUNSUN, EPOSTA, YETKILI FROM CARIGEN",
    'stoklar': "SELECT REF, STK, STA, STB, KDV, ALIS1_1, SAT1_1, TURU, GORUNSUN FROM STOKGEN",
    'kasalar': "SELECT KASAREFNO, KASAKODU, KASAADI FROM KASAGEN",
    'bankalar': "SELECT BANKAREFNO, BANKAKODU, BANKAADI, SUBESI, HESAPNO, IBAN, HESAPADI, DOVIZC FROM BANKGEN",
    'islemler': """SELECT REF, P_ID, TARIH, ISLEMTURU, ISLEMAC, ISLEMTIPI, BORA, EVRAKNO, ACIKLAMA, CARIREF, KASAREF, BANKAREF,
        CARIREF2, KASAREF2, BANKAREF2, TUTARB, TUTARA, VADETARIHI, EVRAKP_ID FROM CBKISLEM WHERE ISNULL(SILINDI,0)=0""",
    'faturalar': """SELECT SIRANO, P_ID, TUR, TURAC, AORS, EVRAKNO, EVRAKTAR, VADETARIHI, CARIREF, CARIADI, KASAKODU, GENELTOPLAM,
        TOPLAMKDV, ACIKLAMA, ISNULL(IPTAL,0) IPTAL FROM FATURA WHERE ISNULL(SILINDI,0)=0""",
    'faturaSatirlari': """SELECT P_ID, SATIRREF, STOKREF, STK, STA, STB, MIKTAR, BRFTL, TUTARTL, INDTL, KDVY, KDVTL, KDVDH, ACIKLAMA
        FROM FATURA_ALT WHERE ISNULL(SILINDI,0)=0 ORDER BY P_ID, SATIRREF""",
    'stokFisleri': """SELECT P_ID, TUR, TURAC, TARIH, EVRAKNO, STOKREF, STK, MIKTAR, BRFTL, TUTARTL FROM IRSALIYE_ALT
        WHERE ISNULL(SILINDI,0)=0""",
    'cekBordrolari': """SELECT BRDNO, BRDTUR, BRDTAR, CARIREF, KASAREF, BANKAREF, TUTAR, ACIKLAMA, P_ID FROM CEKBORDRO
        WHERE ISNULL(SILINDI,0)=0""",
    'cekHareketleri': """SELECT REF, PRTFYNO, VADE, TUR, DURUM, BORDRONO, BRDTUR, TUTAR, CEKNO, BANKA, BANKASUBE, HESAPNO, BORCLU,
        CARIREF, DEVIR, DDTARIHI, TNZMTAR, BRDKASAREFNO, BRDBANKAREFNO FROM BORDROCEKLER WHERE ISNULL(SILINDI,0)=0 ORDER BY PRTFYNO, DDTARIHI, REF""",
}


def deger(v):
    if isinstance(v, datetime.datetime):
        return None if v.year < 1950 else v.date().isoformat()
    if isinstance(v, decimal.Decimal):
        return float(v)
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--sunucu', default='localhost')
    a.add_argument('--kullanici', default='sa')
    a.add_argument('--sifre', required=True)
    a.add_argument('--veritabani', required=True)
    a.add_argument('--yil', type=int, required=True)
    a.add_argument('--firma', default='')
    a.add_argument('--cikti', required=True)
    g = a.parse_args()
    db = pymssql.connect(g.sunucu, g.kullanici, g.sifre, g.veritabani, charset='UTF-8')
    c = db.cursor(as_dict=True)
    dokum = {'tur': 'zirve-veritabani', 'surum': 1, 'yil': g.yil, 'firma': g.firma, 'olusturma': datetime.datetime.now().isoformat(timespec='seconds')}
    for ad, sql in TABLOLAR.items():
        c.execute(sql)
        satirlar = c.fetchall()
        # Boş alanlar yazılmaz (dosya küçük kalır).
        dokum[ad] = [{k: deger(v) for k, v in r.items() if deger(v) not in (None, '')} for r in satirlar]
        print(f'{ad}: {len(satirlar)}')
    with gzip.open(g.cikti, 'wt', encoding='utf-8') as f:
        json.dump(dokum, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
