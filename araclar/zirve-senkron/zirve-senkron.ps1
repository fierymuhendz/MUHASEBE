<#
  Zirve otomatik aktarımı: Görev Zamanlayıcı her 5 dakikada bir çalıştırır (kur.ps1).
  - 18:50–19:05 arası ve SQL Server kapalıyken hiçbir şey yapmaz (18:55 SQL durdurma + 19:00 yedek).
  - Her yıl için önce Zirve'deki değişiklik parmak izine bakar; değişmediyse siteye gitmez.
  - Değiştiyse yılın dökümünü alır (oku.ps1, salt okunur) ve siteye yalnızca değişen kayıtları yazar (senkron.mjs).
  -Istek -Yillar "2026,2027": Ayarlar sayfasındaki "Zirve'den şimdi eşitle" düğmesi (senkron.mjs --dinle çağırır).
    Parmak izine bakmadan verilen yılları okur, ilerlemeyi "@@ <yıl> <aşama>" satırlarıyla (yalnızca ASCII) bildirir.
  Ayarlar: ayar.json (bu klasörde). Günlük: log\zirve-senkron-YYYY-MM.log
#>
param([switch]$Zorla, [switch]$Istek, [string]$Yillar = '')
$ErrorActionPreference = 'Stop'
$Klasor = $PSScriptRoot
$LogKlasor = Join-Path $Klasor 'log'
$DurumKlasor = Join-Path $Klasor 'durum'
New-Item -ItemType Directory -Force -Path $LogKlasor, $DurumKlasor | Out-Null
$Log = Join-Path $LogKlasor ("zirve-senkron-{0}.log" -f (Get-Date -Format 'yyyy-MM'))
function Yaz([string]$m) { Add-Content -Path $Log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m) }

function Bildir([int]$yil, [string]$asama) { if ($Istek) { [Console]::Out.WriteLine("@@ $yil $asama"); [Console]::Out.Flush() } }

$Ayar = Get-Content -Raw -Encoding UTF8 (Join-Path $Klasor 'ayar.json') | ConvertFrom-Json
$Node = Join-Path $Klasor 'node\node.exe'

# Aynı anda tek aktarım.
$kilit = New-Object System.Threading.Mutex($false, 'Global\SiteZirveAktarimi')
$alindi = $false
try { $alindi = $kilit.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $alindi = $true }
if (-not $alindi) {
  if (-not $Istek) { return }
  # Düğmeyle istendi: süren otomatik aktarımın bitmesi beklenir.
  Bildir 0 'sirada'
  try { $alindi = $kilit.WaitOne([TimeSpan]::FromMinutes(15)) } catch [System.Threading.AbandonedMutexException] { $alindi = $true }
  if (-not $alindi) { Bildir 0 'mesgul'; return }
}
Bildir 0 'basladi'
try {
  $simdi = Get-Date
  $dur = $simdi.Date.AddHours(18).AddMinutes(50)
  $basla = $simdi.Date.AddHours(19).AddMinutes(5)
  if (-not $Zorla -and $simdi -ge $dur -and $simdi -lt $basla) { Bildir 0 'yedek-saati'; return }
  $servis = Get-Service -Name $Ayar.sqlServis -ErrorAction SilentlyContinue
  if (-not $servis -or $servis.Status -ne 'Running') { Bildir 0 'sql-kapali'; return }

  # Parantez şart: PowerShell'de virgül eksiden önce gelir.
  # Değişken adı $yillar olamaz: PowerShell büyük/küçük harf ayırmaz, -Yillar parametresiyle çakışır.
  $yilListesi = if ($Yillar) { @($Yillar -split ',' | ForEach-Object { [int]$_ }) } else { @(($simdi.Year - 1), $simdi.Year) }
  foreach ($yil in $yilListesi) {
    $vt = $Ayar.veritabaniDeseni -replace '\{yil\}', $yil
    $izDosyasi = Join-Path $DurumKlasor "parmakizi-$yil.txt"
    try {
      $iz = & (Join-Path $Klasor 'oku.ps1') -Sunucu $Ayar.sqlSunucu -Veritabani $vt -ParmakIzi
    } catch {
      Yaz "$yil HATA (Zirve okunamadı): $($_.Exception.Message)"
      Bildir $yil 'hata'
      continue
    }
    if ($iz -eq 'YOK') { Bildir $yil 'yok'; continue } # o yılın Zirve veritabanı yok
    $eski = if (Test-Path $izDosyasi) { (Get-Content -Raw $izDosyasi).Trim() } else { '' }
    if (-not $Zorla -and -not $Istek -and $iz -eq $eski) { continue }

    $dokum = Join-Path $DurumKlasor "dokum-$yil.json"
    Bildir $yil 'okunuyor'
    $sure = [System.Diagnostics.Stopwatch]::StartNew()
    try {
      & (Join-Path $Klasor 'oku.ps1') -Sunucu $Ayar.sqlSunucu -Veritabani $vt -Yil $yil -Firma $Ayar.zirveFirma -Cikti $dokum | Out-Null
      # Okuma sırasında Zirve'de kayıt yapıldıysa yarım fiş okunmuş olabilir. Mesai saatinde bu her turda olur,
      # bu yüzden döküm yine yazılır; kaydedilen parmak izi okuma öncesinin izi olduğundan sonraki tur yılı
      # yeniden okur ve yarım kalan fişi tamamlar.
      $iz2 = & (Join-Path $Klasor 'oku.ps1') -Sunucu $Ayar.sqlSunucu -Veritabani $vt -ParmakIzi
      if ($iz2 -ne $iz) { Yaz "$yil okuma sırasında Zirve'de değişiklik oldu; okunan hal yazılıyor, sonraki turda yeniden okunacak" }
    } catch {
      Yaz "$yil HATA (döküm alınamadı): $($_.Exception.Message)"
      Bildir $yil 'hata'
      continue
    }
    Bildir $yil 'yaziliyor'
    $sonucArg = if ($Istek) { @('--sonuc', (Join-Path $DurumKlasor "sonuc-$yil.json")) } else { @() }
    # Node'un uyarı çıktısı (stderr) PowerShell 5.1'de hata sayılmasın.
    $ErrorActionPreference = 'Continue'
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 # Node çıktısındaki Türkçe harfler bozulmasın.
    $cikti = & $Node (Join-Path $Klasor 'senkron.mjs') --ayar (Join-Path $Klasor 'ayar.json') --dokum $dokum @sonucArg 2>&1 | ForEach-Object { "$_" }
    $kod = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    foreach ($satir in $cikti) { Yaz "$yil $satir" }
    if ($kod -eq 0) {
      Set-Content -Path $izDosyasi -Value $iz -Encoding ASCII
      Yaz ("$yil tamam ({0:N0} sn)" -f $sure.Elapsed.TotalSeconds)
      Bildir $yil 'tamam'
    } elseif ($kod -eq 2) {
      # Güvenlik nedeniyle yazılmadı (ör. sitede devir açılışı var): Zirve'de yeni değişiklik olana kadar tekrar denenmez.
      Set-Content -Path $izDosyasi -Value $iz -Encoding ASCII
      Yaz "$yil aktarım güvenlik nedeniyle yapılmadı; yukarıdaki nedene bakın"
      Bildir $yil 'guvenlik'
    } else {
      Yaz "$yil aktarım yapılamadı (kod $kod); sonraki turda tekrar denenecek"
      Bildir $yil 'hata'
    }
  }
} catch {
  Yaz "HATA: $($_.Exception.Message)"
  Bildir 0 'program'
} finally {
  $kilit.ReleaseMutex()
  $kilit.Dispose()
}
