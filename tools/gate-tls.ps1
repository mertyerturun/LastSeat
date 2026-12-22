using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
param([string] $Interface = 'Wi-Fi')
$ErrorActionPreference = 'Stop'
$ip = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
  Where-Object Name -eq $Interface | ForEach-Object { $_.GetIPProperties().UnicastAddresses } |
  Where-Object { $_.PrefixLength -eq 24 -and $_.Address.IPAddressToString -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } |
  Select-Object -First 1 -ExpandProperty Address
if (!$ip) { throw 'Private Wi-Fi IPv4 /24 required' }
$folder = Join-Path $PSScriptRoot "../.gate-tls/$ip"
if (Test-Path $folder) { throw 'Certificate folder exists' }
$issuer = [RSA]::Create(3072)
$key = [RSA]::Create(2048)
try {
  $start = [DateTimeOffset]::UtcNow.AddMinutes(-5)
  $root = [CertificateRequest]::new("CN=LastSeat Local $ip",$issuer,[HashAlgorithmName]::SHA256,[RSASignaturePadding]::Pkcs1)
  $root.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true,$true,0,$true))
  $root.CertificateExtensions.Add([X509KeyUsageExtension]::new('KeyCertSign,CrlSign',$true))
  $ca = $root.CreateSelfSigned($start,$start.AddDays(180))
  $leaf = [CertificateRequest]::new("CN=$ip",$key,[HashAlgorithmName]::SHA256,[RSASignaturePadding]::Pkcs1)
  $leaf.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false,$false,0,$true))
  $leaf.CertificateExtensions.Add([X509KeyUsageExtension]::new('DigitalSignature,KeyEncipherment',$true))
  $oids = [OidCollection]::new()
  [void]$oids.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
  $leaf.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($oids,$false))
  $san = [SubjectAlternativeNameBuilder]::new()
  $san.AddIpAddress($ip)
  $leaf.CertificateExtensions.Add($san.Build())
  $cert = $leaf.Create($ca,$start,$start.AddDays(179),[RandomNumberGenerator]::GetBytes(16))
  [void](New-Item -ItemType Directory -Path $folder)
  [IO.File]::WriteAllBytes("$folder/LastSeat.crt",$ca.RawData)
  [IO.File]::WriteAllText("$folder/gate.pem",$cert.ExportCertificatePem())
  [IO.File]::WriteAllText("$folder/gate.key",$key.ExportPkcs8PrivateKeyPem())
  Write-Output "Transfer ONLY LastSeat.crt from $folder"
  Write-Output $ca.GetCertHashString([HashAlgorithmName]::SHA256)
} finally {
  if ($ca) { $ca.Dispose() }
  $key.Dispose()
  $issuer.Dispose()
}
