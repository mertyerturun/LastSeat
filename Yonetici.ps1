$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$account = (Read-Host 'Cinema Club kullanici adi').Trim()
if ($account -cnotmatch '^[A-Za-z0-9_]{3,24}$') {
    Write-Error 'Gecerli bir kullanici adi girin.'
}
$choice = Read-Host "$account icin yonetici yetkisi ver (1) veya yetkiyi kaldir (2). Iptal icin Enter"
switch ($choice) {
    '1' { $operation = 'grant' }
    '2' { $operation = 'revoke' }
    default { exit 0 }
}
docker compose exec -T app node src/house.js $account $operation
if ($LASTEXITCODE -ne 0) {
    Write-Error 'Islem tamamlanamadi. Docker durumunu ve kullanici adini kontrol edin.'
}
Write-Host 'Profil sayfasini yenileyin. Yonetici paneli uygulamadaki /#manager adresindedir.'
