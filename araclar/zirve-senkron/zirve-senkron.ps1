<#
  Zirve otomatik aktarımı: Görev Zamanlayıcı her 5 dakikada bir çalıştırır (kur.ps1).
  - 18:50–19:05 arası ve SQL Server kapalıyken hiçbir şey yapmaz (18:55 SQL durdurma + 19:00 yedek).
  - Her yıl için önce Zirve'deki değişiklik parmak izine bakar; değişmediyse siteye gitmez.
  - Değiştiyse yılın dökümünü alır (oku.ps1, salt okunur) ve siteye yalnızca değişen kayıtları yazar (senkron.mjs).
  Ayarlar: ayar.json (bu klasörde). Günlük: log\zirve-senkron-YYYY-MM.log
#>
param([switch]$Zorla)
$ErrorActionPreference = 'Stop'
$Klasor = $PSScriptRoot
$LogKlasor = Join-Path $Klasor 'log'
$DurumKlasor = Join-Path $Klasor 'durum'
New-Item -ItemType Directory -Force -Path $LogKlasor, $DurumKlasor | Out-Null
$Log = Join-Path $LogKlasor ("zirve-senkron-{0}.log" -f (Get-Date -Format 'yyyy-MM'))
function Yaz([string]$m) { Add-Content -Path $Log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m) }

$Ayar = Get-Content -Raw -Encoding UTF8 (Join-Path $Klasor 'ayar.json') | ConvertFrom-Json
$Node = Join-Path $Klasor 'node\node.exe'

# Aynı anda tek aktarım.
$kilit = New-Object System.Threading.Mutex($false, 'Global\SiteZirveAktarimi')
if (-not $kilit.WaitOne(0)) { return }
try {
  $simdi = Get-Date
  $dur = $simdi.Date.AddHours(18).AddMinutes(50)
  $basla = $simdi.Date.AddHours(19).AddMinutes(5)
  if (-not $Zorla -and $simdi -ge $dur -and $simdi -lt $basla) { return }
  $servis = Get-Service -Name $Ayar.sqlServis -ErrorAction SilentlyContinue
  if (-not $servis -or $servis.Status -ne 'Running') { return }

  # Parantez şart: PowerShell'de virgül eksiden önce gelir.
  $yillar = @(($simdi.Year - 1), $simdi.Year)
  foreach ($yil in $yillar) {
    $vt = $Ayar.veritabaniDeseni -replace '\{yil\}', $yil
    $izDosyasi = Join-Path $DurumKlasor "parmakizi-$yil.txt"
    try {
      $iz = & (Join-Path $Klasor 'oku.ps1') -Sunucu $Ayar.sqlSunucu -Veritabani $vt -ParmakIzi
    } catch {
      Yaz "$yil HATA (Zirve okunamadı): $($_.Exception.Message)"
      continue
    }
    if ($iz -eq 'YOK') { continue } # o yılın Zirve veritabanı yok
    $eski = if (Test-Path $izDosyasi) { (Get-Content -Raw $izDosyasi).Trim() } else { '' }
    if (-not $Zorla -and $iz -eq $eski) { continue }

    $dokum = Join-Path $DurumKlasor "dokum-$yil.json"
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
      continue
    }
    # Node'un uyarı çıktısı (stderr) PowerShell 5.1'de hata sayılmasın.
    $ErrorActionPreference = 'Continue'
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 # Node çıktısındaki Türkçe harfler bozulmasın.
    $cikti = & $Node (Join-Path $Klasor 'senkron.mjs') --ayar (Join-Path $Klasor 'ayar.json') --dokum $dokum 2>&1 | ForEach-Object { "$_" }
    $kod = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    foreach ($satir in $cikti) { Yaz "$yil $satir" }
    if ($kod -eq 0) {
      Set-Content -Path $izDosyasi -Value $iz -Encoding ASCII
      Yaz ("$yil tamam ({0:N0} sn)" -f $sure.Elapsed.TotalSeconds)
    } elseif ($kod -eq 2) {
      # Güvenlik nedeniyle yazılmadı (ör. sitede devir açılışı var): Zirve'de yeni değişiklik olana kadar tekrar denenmez.
      Set-Content -Path $izDosyasi -Value $iz -Encoding ASCII
      Yaz "$yil aktarım güvenlik nedeniyle yapılmadı; yukarıdaki nedene bakın"
    } else {
      Yaz "$yil aktarım yapılamadı (kod $kod); sonraki turda tekrar denenecek"
    }
  }
} catch {
  Yaz "HATA: $($_.Exception.Message)"
} finally {
  $kilit.ReleaseMutex()
  $kilit.Dispose()
}
