# StarWave Events - SSL Certificate Setup
# Run as Administrator (called by start-cms.bat)

param(
    [string]$SslDir = "$PSScriptRoot\ssl",
    [string]$Domain = "d30nf10rxw3cm5.cloudfront.net",
    [string]$OpenSsl = "C:\Program Files\Git\usr\bin\openssl.exe"
)

$pfxPath  = "$SslDir\server.pfx"
$crtPath  = "$SslDir\server.crt"
$keyPath  = "$SslDir\server.key"
$pfxPass  = "starwave2026"
$secPwd   = ConvertTo-SecureString $pfxPass -AsPlainText -Force

# ── 1. Check whether a trusted cert already exists ───────────────────────────
$existing = Get-ChildItem "Cert:\LocalMachine\Root" |
    Where-Object { $_.Subject -like "*$Domain*" -and $_.NotAfter -gt (Get-Date) }

if ($existing -and (Test-Path $crtPath) -and (Test-Path $keyPath)) {
    Write-Host "[SSL] Trusted certificate already installed. Skipping."
    exit 0
}

Write-Host "[SSL] Generating trusted certificate for $Domain ..."

# ── 2. Generate the cert in CurrentUser\My ───────────────────────────────────
$cert = New-SelfSignedCertificate `
    -Subject "CN=$Domain" `
    -DnsName $Domain, "localhost" `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -NotAfter (Get-Date).AddYears(10) `
    -KeyAlgorithm RSA `
    -KeyLength 2048 `
    -HashAlgorithm SHA256 `
    -KeyUsage DigitalSignature, KeyEncipherment `
    -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.1")

# ── 3. Export to PFX ─────────────────────────────────────────────────────────
New-Item -ItemType Directory -Path $SslDir -Force | Out-Null
Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $secPwd -Force | Out-Null
Write-Host "[SSL] Certificate exported to $pfxPath"

# ── 4. Extract PEM files for Node.js using openssl ───────────────────────────
if (Test-Path $OpenSsl) {
    & $OpenSsl pkcs12 -in $pfxPath -nocerts -nodes -out $keyPath -passin pass:$pfxPass 2>&1 | Out-Null
    & $OpenSsl pkcs12 -in $pfxPath -clcerts -nokeys -out $crtPath -passin pass:$pfxPass 2>&1 | Out-Null
    Write-Host "[SSL] PEM key and certificate written."
} else {
    $cerPath = "$SslDir\server.cer"
    Export-Certificate -Cert $cert -FilePath $cerPath -Type CERT -Force | Out-Null
    & certutil -encode $cerPath $crtPath 2>&1 | Out-Null
    Write-Host "[SSL] Certificate written (no openssl)."
}

# ── 5. Install into LocalMachine Trusted Root (machine-wide, all users) ──────
#       certutil -addstore Root (no -user) targets LocalMachine\Root and works
#       from this already-elevated session, so Chrome for every user trusts it.
$certutilOut = & certutil -addstore Root $crtPath 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "[SSL] Certificate trusted in LocalMachine Root store."
} else {
    # Fallback: direct .NET X509Store install into LocalMachine\Root
    $rootStore = New-Object System.Security.Cryptography.X509Certificates.X509Store(
        [System.Security.Cryptography.X509Certificates.StoreName]::Root,
        [System.Security.Cryptography.X509Certificates.StoreLocation]::LocalMachine
    )
    $rootStore.Open("ReadWrite")
    $rootStore.Add($cert)
    $rootStore.Close()
    Write-Host "[SSL] Certificate added to Trusted Root via .NET X509Store (LocalMachine)."
}

Write-Host "[SSL] Setup complete. Chrome will trust https://$Domain/"
