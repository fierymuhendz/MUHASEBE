<#
  Akşam yedeği bitince Zirve SQL Server'ını yeniden başlatır (kur.ps1 iki görevle çağırır: yedek "tamamlandı"
  olayı ve 19:45 güvencesi). SQL zaten çalışıyorsa hiçbir şey yapmaz. 18:55'teki durdurma görevine dokunmaz.
#>
$ErrorActionPreference = 'Stop'
$Klasor = $PSScriptRoot
$Ayar = Get-Content -Raw -Encoding UTF8 (Join-Path $Klasor 'ayar.json') | ConvertFrom-Json
$LogKlasor = Join-Path $Klasor 'log'
New-Item -ItemType Directory -Force -Path $LogKlasor | Out-Null
$Log = Join-Path $LogKlasor ("zirve-senkron-{0}.log" -f (Get-Date -Format 'yyyy-MM'))
function Yaz([string]$m) { Add-Content -Path $Log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m) }

$servis = Get-Service -Name $Ayar.sqlServis -ErrorAction SilentlyContinue
if (-not $servis) { Yaz "SQL başlat: '$($Ayar.sqlServis)' servisi bulunamadı"; return }
if ($servis.Status -eq 'Running') { return }
try {
  if ($Ayar.sqlBaslatBat -and (Test-Path $Ayar.sqlBaslatBat)) {
    # Zirve'nin kendi dosyası: SQL'i, ZirveSunucu'yu ve ZirveServisi'ni başlatır.
    & cmd.exe /c "`"$($Ayar.sqlBaslatBat)`"" | Out-Null
  } else {
    Start-Service -Name $Ayar.sqlServis
  }
  $servis.WaitForStatus('Running', [TimeSpan]::FromMinutes(2))
  Yaz 'SQL başlatıldı (akşam yedeğinden sonra)'
} catch {
  Yaz "SQL başlatılamadı: $($_.Exception.Message)"
}
