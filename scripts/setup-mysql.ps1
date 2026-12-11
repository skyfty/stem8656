param(
  [string]$AdminUser = 'root',
  [string]$Database = 'stem86_app',
  [string]$AppUser = 'stem86_app',
  [string]$AppPassword = ''
)

$ErrorActionPreference = 'Stop'
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
if (-not (Test-Path -LiteralPath $mysql)) {
  throw "mysql.exe not found: $mysql"
}
if (-not $AppPassword) {
  $secure = Read-Host "Password for new MySQL user '$AppUser'" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $AppPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

$adminPassword = Read-Host "MySQL administrator password for '$AdminUser'" -AsSecureString
$adminBstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($adminPassword)
try {
  $env:MYSQL_PWD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($adminBstr)
  $escapedPassword = $AppPassword.Replace("'", "''")
  $sql = @"
CREATE DATABASE IF NOT EXISTS ``$Database`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$AppUser'@'localhost' IDENTIFIED BY '$escapedPassword';
ALTER USER '$AppUser'@'localhost' IDENTIFIED BY '$escapedPassword';
GRANT ALL PRIVILEGES ON ``$Database``.* TO '$AppUser'@'localhost';
FLUSH PRIVILEGES;
"@
  & $mysql -u $AdminUser -e $sql
  if ($LASTEXITCODE -ne 0) {
    throw 'MySQL database/user setup failed.'
  }
} finally {
  Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($adminBstr)
}

Write-Host ''
Write-Host "Database '$Database' and user '$AppUser' are ready."
Write-Host 'Set apps/api/.env DATABASE_URL to:'
Write-Host "mysql://$AppUser`:YOUR_PASSWORD@127.0.0.1:3306/$Database"
Write-Host 'Then run: pnpm db:generate:mysql; pnpm db:push:mysql; pnpm db:seed'
