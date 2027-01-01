<#
  Zirve otomatik aktarımı, okuma tarafı: Zirve'nin SQL Server'ındaki yıllık ticari veritabanından
  (ör. "1.MAHMUTOĞULLARI_2026T") siteye aktarılacak tabloları ZirveDokum biçiminde JSON'a yazar
  (tools/zirve-dokum/dokum.py ile aynı tablolar ve alanlar).

  YALNIZCA OKUR: bütün sorgular READ UNCOMMITTED (NOLOCK) ile, her zaman geri alınan (ROLLBACK) bir işlem
  içinde çalışır. Zirve'yi bekletmez, Zirve verisine hiçbir şey yazamaz.

  Kullanım:
    oku.ps1 -Sunucu ".\ZRVSQL2014" -Veritabani "1.MAHMUTOĞULLARI_2026T" -Yil 2026 -Cikti C:\...\2026.json
    oku.ps1 -Sunucu ... -Veritabani ... -ParmakIzi      # yalnızca değişiklik parmak izini yazar (hızlı)
#>
param(
  [Parameter(Mandatory = $true)][string]$Sunucu,
  [Parameter(Mandatory = $true)][string]$Veritabani,
  [int]$Yil,
  [string]$Firma = '',
  [string]$Cikti,
  [switch]$ParmakIzi
)
$ErrorActionPreference = 'Stop'

$Tablolar = [ordered]@{
  cariler         = 'SELECT REF, CRK, STA, VERGINO, VERGID, TEL, AKTEL, CEP, CEPALAN, ADRES1, ADRES2, SEMT, SEHIR, ALICIORSATICI, GORUNSUN, EPOSTA, YETKILI FROM CARIGEN'
  stoklar         = 'SELECT REF, STK, STA, STB, KDV, ALIS1_1, SAT1_1, TURU, GORUNSUN FROM STOKGEN'
  kasalar         = 'SELECT KASAREFNO, KASAKODU, KASAADI FROM KASAGEN'
  bankalar        = 'SELECT BANKAREFNO, BANKAKODU, BANKAADI, SUBESI, HESAPNO, IBAN, HESAPADI, DOVIZC FROM BANKGEN'
  islemler        = 'SELECT REF, P_ID, TARIH, ISLEMTURU, ISLEMAC, ISLEMTIPI, BORA, EVRAKNO, ACIKLAMA, CARIREF, KASAREF, BANKAREF, CARIREF2, KASAREF2, BANKAREF2, TUTARB, TUTARA, VADETARIHI, EVRAKP_ID FROM CBKISLEM WHERE ISNULL(SILINDI,0)=0'
  faturalar       = 'SELECT SIRANO, P_ID, TUR, TURAC, AORS, EVRAKNO, EVRAKTAR, VADETARIHI, CARIREF, CARIADI, KASAKODU, GENELTOPLAM, TOPLAMKDV, ACIKLAMA, ISNULL(IPTAL,0) IPTAL FROM FATURA WHERE ISNULL(SILINDI,0)=0'
  faturaSatirlari = 'SELECT P_ID, SATIRREF, STOKREF, STK, STA, STB, MIKTAR, BRFTL, TUTARTL, INDTL, KDVY, KDVTL, KDVDH, ACIKLAMA FROM FATURA_ALT WHERE ISNULL(SILINDI,0)=0 ORDER BY P_ID, SATIRREF'
  stokFisleri     = 'SELECT P_ID, TUR, TURAC, TARIH, EVRAKNO, STOKREF, STK, MIKTAR, BRFTL, TUTARTL FROM IRSALIYE_ALT WHERE ISNULL(SILINDI,0)=0'
  cekBordrolari   = 'SELECT BRDNO, BRDTUR, BRDTAR, CARIREF, KASAREF, BANKAREF, TUTAR, ACIKLAMA, P_ID FROM CEKBORDRO WHERE ISNULL(SILINDI,0)=0'
  cekHareketleri  = 'SELECT REF, PRTFYNO, VADE, TUR, DURUM, BORDRONO, BRDTUR, TUTAR, CEKNO, BANKA, BANKASUBE, HESAPNO, BORCLU, CARIREF, DEVIR, DDTARIHI, TNZMTAR, BRDKASAREFNO, BRDBANKAREFNO FROM BORDROCEKLER WHERE ISNULL(SILINDI,0)=0 ORDER BY PRTFYNO, DDTARIHI, REF'
}
# Parmak izi: tablo başına kayıt sayısı + en büyük RowVersiyon (yoksa satır sağlaması). Silme ve düzeltme de değiştirir.
$IzTablolari = 'CARIGEN', 'STOKGEN', 'KASAGEN', 'BANKGEN', 'CBKISLEM', 'FATURA', 'FATURA_ALT', 'IRSALIYE_ALT', 'CEKBORDRO', 'BORDROCEKLER'

$inv = [System.Globalization.CultureInfo]::InvariantCulture

function JsonMetin([string]$s) {
  $sb = New-Object System.Text.StringBuilder ($s.Length + 2)
  [void]$sb.Append('"')
  foreach ($c in $s.ToCharArray()) {
    switch ($c) {
      '"' { [void]$sb.Append('\"') }
      '\' { [void]$sb.Append('\\') }
      "`n" { [void]$sb.Append('\n') }
      "`r" { [void]$sb.Append('\r') }
      "`t" { [void]$sb.Append('\t') }
      default {
        if ([int]$c -lt 32) { [void]$sb.Append(('\u{0:x4}' -f [int]$c)) } else { [void]$sb.Append($c) }
      }
    }
  }
  [void]$sb.Append('"')
  return $sb.ToString()
}

# dokum.py `deger()` ile aynı: 1950 öncesi tarih yok sayılır, metin kırpılır, boş alan yazılmaz.
function JsonDeger($v) {
  if ($null -eq $v -or $v -is [System.DBNull]) { return $null }
  if ($v -is [datetime]) { if ($v.Year -lt 1950) { return $null }; return '"' + $v.ToString('yyyy-MM-dd', $inv) + '"' }
  if ($v -is [string]) { $t = $v.Trim(); if ($t.Length -eq 0) { return $null }; return (JsonMetin $t) }
  if ($v -is [bool]) { if ($v) { return 'true' } else { return 'false' } }
  if ($v -is [decimal] -or $v -is [double] -or $v -is [single]) { return ([double]$v).ToString('R', $inv) }
  if ($v -is [byte[]]) { return $null }
  return ([System.Convert]::ToString($v, $inv))
}

# Hızlı yazıcı: aynı kurallar derlenmiş C# ile. PowerShell döngüsü yüz binlerce satırda dakikalar sürüyor;
# okuma kısaldıkça Zirve'de o sırada kayıt yapılma (yarım fiş) olasılığı da düşer. Derlenemezse eski yol kullanılır.
# Windows PowerShell 5.1 derleyicisi C# 5'tir: yeni söz dizimi kullanmayın.
$Hizli = $false
if (-not $ParmakIzi) {
  try {
    Add-Type -ReferencedAssemblies 'System.Data', 'System.Xml' -TypeDefinition @'
using System;
using System.Data;
using System.Globalization;
using System.IO;
public static class ZirveJsonYazici {
  static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
  public static void Metin(TextWriter y, string s) {
    y.Write('"');
    foreach (char c in s) {
      switch (c) {
        case '"': y.Write("\\\""); break;
        case '\\': y.Write("\\\\"); break;
        case '\n': y.Write("\\n"); break;
        case '\r': y.Write("\\r"); break;
        case '\t': y.Write("\\t"); break;
        default:
          if (c < 32) { y.Write("\\u"); y.Write(((int)c).ToString("x4", Inv)); } else { y.Write(c); }
          break;
      }
    }
    y.Write('"');
  }
  public static int Satirlar(IDataReader o, TextWriter y) {
    int adet = 0;
    int n = o.FieldCount;
    while (o.Read()) {
      if (adet > 0) y.Write(',');
      y.Write('{');
      bool ilk = true;
      for (int i = 0; i < n; i++) {
        object v = o.GetValue(i);
        if (v == null || v is DBNull || v is byte[]) continue;
        string m = v as string;
        if (m != null) { m = m.Trim(); if (m.Length == 0) continue; }
        if (v is DateTime && ((DateTime)v).Year < 1950) continue;
        if (!ilk) y.Write(',');
        ilk = false;
        Metin(y, o.GetName(i));
        y.Write(':');
        if (m != null) Metin(y, m);
        else if (v is DateTime) { y.Write('"'); y.Write(((DateTime)v).ToString("yyyy-MM-dd", Inv)); y.Write('"'); }
        else if (v is bool) y.Write((bool)v ? "true" : "false");
        else if (v is decimal || v is double || v is float) y.Write(Convert.ToDouble(v, Inv).ToString("R", Inv));
        else y.Write(Convert.ToString(v, Inv));
      }
      y.Write('}');
      adet++;
    }
    return adet;
  }
}
'@
    $Hizli = $true
  } catch { $Hizli = $false }
}

$baglanti = New-Object System.Data.SqlClient.SqlConnection "Server=$Sunucu;Database=master;Integrated Security=True;Application Name=Site Zirve Aktarimi (salt okunur);Connect Timeout=15"
$baglanti.Open()
$var = $baglanti.CreateCommand()
$var.CommandText = 'SELECT DB_ID(@vt)'
[void]$var.Parameters.AddWithValue('@vt', $Veritabani)
if ($var.ExecuteScalar() -is [System.DBNull]) {
  $baglanti.Close()
  if ($ParmakIzi) { Write-Output 'YOK'; return }
  throw "Zirve veritabanı bulunamadı: $Veritabani"
}
$baglanti.ChangeDatabase($Veritabani)
$islem = $baglanti.BeginTransaction([System.Data.IsolationLevel]::ReadUncommitted)
try {
  function Sorgu([string]$sql) {
    $k = $baglanti.CreateCommand()
    $k.Transaction = $islem
    $k.CommandTimeout = 120
    $k.CommandText = $sql
    return $k
  }

  if ($ParmakIzi) {
    $parcalar = @()
    foreach ($t in $IzTablolari) {
      $rv = (Sorgu "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '$t' AND COLUMN_NAME = 'RowVersiyon'").ExecuteScalar()
      $sql = if ($rv -gt 0) { "SELECT CAST(COUNT_BIG(*) AS varchar(20)) + ':' + ISNULL(CONVERT(varchar(20), CAST(MAX(RowVersiyon) AS bigint)), '-') FROM [$t]" }
             else { "SELECT CAST(COUNT_BIG(*) AS varchar(20)) + ':' + ISNULL(CAST(CHECKSUM_AGG(BINARY_CHECKSUM(*)) AS varchar(20)), '-') FROM [$t]" }
      $parcalar += "$t=" + (Sorgu $sql).ExecuteScalar()
    }
    Write-Output ($parcalar -join ';')
    return
  }

  if (-not $Cikti -or -not $Yil) { throw 'Döküm için -Yil ve -Cikti gerekli' }
  $yazici = New-Object System.IO.StreamWriter($Cikti, $false, (New-Object System.Text.UTF8Encoding($false)))
  try {
    $yazici.Write('{"tur":"zirve-veritabani","surum":1,"yil":' + $Yil + ',"firma":' + (JsonMetin $Firma) + ',"olusturma":"' + (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss', $inv) + '"')
    foreach ($ad in $Tablolar.Keys) {
      $okuyucu = (Sorgu $Tablolar[$ad]).ExecuteReader()
      $adet = 0
      try {
        $alanlar = @(); for ($i = 0; $i -lt $okuyucu.FieldCount; $i++) { $alanlar += (JsonMetin $okuyucu.GetName($i)) }
        $yazici.Write(',"' + $ad + '":[')
        if ($Hizli) { $adet = [ZirveJsonYazici]::Satirlar($okuyucu, $yazici) }
        while (-not $Hizli -and $okuyucu.Read()) {
          if ($adet -gt 0) { $yazici.Write(',') }
          $yazici.Write('{')
          $ilk = $true
          for ($i = 0; $i -lt $okuyucu.FieldCount; $i++) {
            $j = JsonDeger $okuyucu.GetValue($i)
            if ($null -eq $j) { continue }
            if (-not $ilk) { $yazici.Write(',') }
            $yazici.Write($alanlar[$i] + ':' + $j)
            $ilk = $false
          }
          $yazici.Write('}')
          $adet++
        }
        $yazici.Write(']')
      } finally { $okuyucu.Close() }
      Write-Output "${ad}: $adet"
    }
    $yazici.Write('}')
  } finally { $yazici.Close() }
} finally {
  # Yalnızca okuma yapıldı; yine de işlem her zaman geri alınır.
  $islem.Rollback()
  $baglanti.Close()
}
