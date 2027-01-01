<#
  Zirve otomatik aktarımı kurulumu (Zirve bilgisayarında, YÖNETİCİ PowerShell'de bir kez çalıştırılır).
  - Dosyaları sitenin yayınından indirir, taşınabilir Node'u (kurulumsuz, tek klasör) indirir.
  - ayar.json'u yazar (site aktarım kullanıcısının şifresi yalnızca bu bilgisayarda; klasör yalnızca
    SYSTEM ve Yöneticiler tarafından okunabilir).
  - Görev Zamanlayıcı'ya SYSTEM hesabıyla dört görev ekler:
      "Site Zirve Aktarımı"            her 5 dakikada (18:50–19:05 arası ve SQL kapalıyken kendisi bekler)
      "Site SQL Başlat - yedek bitince" Azure yedeği tamamlandı olayında SQL'i başlatır
      "Site SQL Başlat - 19.45"        güvence: SQL hâlâ kapalıysa başlatır
      "Site Zirve Dinleyici"           sürekli açık: sitedeki "Zirve'den şimdi eşitle" düğmesini saniyeler içinde görür
  Mevcut SQLDURDUR görevine ve yedek ayarlarına dokunmaz. Tekrar çalıştırılabilir (görevleri yeniler).

  Örnek:
    powershell -ExecutionPolicy Bypass -File kur.ps1 -Kullanici zirve.aktarim -Sifre '...'
  Kaldırmak için: kur.ps1 -Kaldir
#>
param(
  [string]$Kullanici,
  [string]$Sifre,
  [string]$Klasor = 'C:\ZirveSenkron',
  [string]$SiteAdresi = 'https://fierymuhendz.github.io/MUHASEBE',
  [string]$SupabaseUrl = 'https://mnbhfmyxtzbgcdvfbefr.supabase.co',
  [string]$AnonKey = 'sb_publishable_ioCVR23NTXA4Wy6Bwh34_w_a2AXeMcK',
  [string]$Firma = 'merkez',
  [string]$ZirveFirma = '1.MAHMUTOĞULLARI',
  [string]$VeritabaniDeseni = '1.MAHMUTOĞULLARI_{yil}T',
  [string]$SqlSunucu = '.\ZRVSQL2014',
  [string]$SqlServis = 'MSSQL$ZRVSQL2014',
  [string]$SqlBaslatBat = 'C:\zirvenet\SQL_Baslat.bat',
  # Azure Backup (MARS) günlüğü: 3 = yedek tamamlandı, 11 = hatalarla tamamlandı (ikisinde de SQL açılır).
  [string]$YedekKanali = 'CloudBackup',
  [int[]]$YedekOlayKimlikleri = @(3, 11),
  [switch]$DosyalariIndirme,
  [switch]$Kaldir
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Gorevler = 'Site Zirve Aktarımı', 'Site SQL Başlat - yedek bitince', 'Site SQL Başlat - 19.45', 'Site Zirve Dinleyici'

$yonetici = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $yonetici) { throw 'Kurulum yönetici olarak çalıştırılmalı (PowerShell → Yönetici olarak çalıştır).' }

if ($Kaldir) {
  foreach ($g in $Gorevler) { Unregister-ScheduledTask -TaskName $g -Confirm:$false -ErrorAction SilentlyContinue }
  Write-Output "Görevler kaldırıldı. Klasör ($Klasor) silinmedi."
  return
}

# Açık dinleyici eski programla kalmasın; kurulum sonunda yeniden başlar.
Stop-ScheduledTask -TaskName $Gorevler[3] -ErrorAction SilentlyContinue

New-Item -ItemType Directory -Force -Path $Klasor, (Join-Path $Klasor 'log'), (Join-Path $Klasor 'durum') | Out-Null

if (-not $DosyalariIndirme) {
  foreach ($f in 'senkron.mjs', 'oku.ps1', 'zirve-senkron.ps1', 'sql-baslat.ps1', 'kur.ps1') {
    Invoke-WebRequest -UseBasicParsing -Uri "$SiteAdresi/araclar/zirve-senkron/$f" -OutFile (Join-Path $Klasor $f)
  }
}
$nodeExe = Join-Path $Klasor 'node\node.exe'
if (-not (Test-Path $nodeExe)) {
  # Node 22 (LTS) taşınabilir sürüm: yalnızca node.exe alınır, sisteme kurulum yapılmaz.
  $kok = 'https://nodejs.org/dist/latest-v22.x'
  $ad = ((Invoke-WebRequest -UseBasicParsing -Uri "$kok/SHASUMS256.txt").Content -split "`n" | Where-Object { $_ -match 'win-x64\.zip' } | Select-Object -First 1) -replace '^\S+\s+', ''
  if (-not $ad) { throw 'Node indirme adresi bulunamadı' }
  $zip = Join-Path $env:TEMP $ad.Trim()
  Invoke-WebRequest -UseBasicParsing -Uri "$kok/$($ad.Trim())" -OutFile $zip
  $acilan = Join-Path $env:TEMP 'site-node-acilan'
  Expand-Archive -Path $zip -DestinationPath $acilan -Force
  New-Item -ItemType Directory -Force -Path (Join-Path $Klasor 'node') | Out-Null
  Copy-Item (Get-ChildItem -Path $acilan -Recurse -Filter node.exe | Select-Object -First 1).FullName $nodeExe -Force
  Remove-Item $zip, $acilan -Recurse -Force
}

$ayarYolu = Join-Path $Klasor 'ayar.json'
$mevcut = if (Test-Path $ayarYolu) { Get-Content -Raw -Encoding UTF8 $ayarYolu | ConvertFrom-Json } else { $null }
if (-not $Kullanici) { $Kullanici = if ($mevcut) { $mevcut.kullanici } else { Read-Host 'Site aktarım kullanıcısı (kullanıcı adı ya da e-posta)' } }
if (-not $Sifre) {
  if ($mevcut -and $mevcut.kullanici -eq $Kullanici) { $Sifre = $mevcut.sifre }
  else { $Sifre = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host 'Şifre' -AsSecureString))) }
}
$ayar = [ordered]@{
  supabaseUrl = $SupabaseUrl; anonKey = $AnonKey; kullanici = $Kullanici; sifre = $Sifre; firma = $Firma
  zirveFirma = $ZirveFirma; veritabaniDeseni = $VeritabaniDeseni; sqlSunucu = $SqlSunucu; sqlServis = $SqlServis; sqlBaslatBat = $SqlBaslatBat
}
[IO.File]::WriteAllText($ayarYolu, ($ayar | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
# Şifre yalnızca SYSTEM ve Yöneticiler tarafından okunabilir.
& icacls.exe $Klasor /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null

$sistem = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount -RunLevel Highest
$ayarlar = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
function PsEylem([string]$betik) {
  New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$(Join-Path $Klasor $betik)`""
}

# 1) Her 5 dakikada aktarım.
$t = New-ScheduledTaskTrigger -Daily -At '00:00'
$t.Repetition = (New-ScheduledTaskTrigger -Once -At '00:00' -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 1)).Repetition
Register-ScheduledTask -TaskName $Gorevler[0] -Action (PsEylem 'zirve-senkron.ps1') -Trigger $t -Principal $sistem -Settings $ayarlar -Description 'Zirve hareketlerini 5 dakikada bir siteye aktarır (salt okunur). 18:50-19:05 arası ve SQL kapalıyken bekler.' -Force | Out-Null

# 2) Azure yedeği tamamlanınca SQL'i başlat (günlük bulunamazsa yalnızca 19:45 güvencesi kalır).
try {
  $sinif = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
  $olay = New-CimInstance -CimClass $sinif -ClientOnly
  $olay.Enabled = $true
  $kosul = ($YedekOlayKimlikleri | ForEach-Object { "EventID=$_" }) -join ' or '
  $olay.Subscription = "<QueryList><Query Id=`"0`" Path=`"$YedekKanali`"><Select Path=`"$YedekKanali`">*[System[($kosul)]]</Select></Query></QueryList>"
  Register-ScheduledTask -TaskName $Gorevler[1] -Action (PsEylem 'sql-baslat.ps1') -Trigger $olay -Principal $sistem -Settings $ayarlar -Description 'Akşam Azure yedeği tamamlanınca Zirve SQL Server''ını başlatır (çalışıyorsa bir şey yapmaz).' -Force | Out-Null
} catch {
  Write-Warning "Yedek bitti olayı için görev eklenemedi ($YedekKanali, olay $($YedekOlayKimlikleri -join '/')): $($_.Exception.Message). SQL yalnızca 19:45'te başlatılacak."
}

# 3) 19:45 güvencesi.
$t3 = New-ScheduledTaskTrigger -Daily -At '19:45'
Register-ScheduledTask -TaskName $Gorevler[2] -Action (PsEylem 'sql-baslat.ps1') -Trigger $t3 -Principal $sistem -Settings $ayarlar -Description 'Güvence: SQL hâlâ kapalıysa 19:45''te başlatır.' -Force | Out-Null

# 4) Sitedeki "Zirve'den şimdi eşitle" düğmesi: dinleyici sürekli açık durur; kapanırsa 5 dakika içinde yeniden başlar.
$dinleyiciEylem = New-ScheduledTaskAction -Execute $nodeExe -Argument "`"$(Join-Path $Klasor 'senkron.mjs')`" --ayar `"$ayarYolu`" --dinle" -WorkingDirectory $Klasor
$dinleyiciAyar = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $Gorevler[3] -Action $dinleyiciEylem -Trigger $t -Principal $sistem -Settings $dinleyiciAyar -Description 'Sitedeki "Zirve''den şimdi eşitle" düğmesini bekler. Kapanırsa 5 dakikada bir yeniden başlatılır.' -Force | Out-Null
Start-ScheduledTask -TaskName $Gorevler[3]

Write-Output "Kurulum tamam: $Klasor"
Write-Output ('Görevler: ' + ($Gorevler -join ', '))
Write-Output "Deneme: powershell -ExecutionPolicy Bypass -File `"$(Join-Path $Klasor 'zirve-senkron.ps1')`" -Zorla   (günlük: $Klasor\log)"
