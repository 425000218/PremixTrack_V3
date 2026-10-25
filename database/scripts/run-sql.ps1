<#
  Chạy script SQL của PremixTrack bản 3 theo thứ tự, LUÔN bằng sqlcmd -f 65001 (UTF-8, G1) và -b (dừng khi lỗi).

  Mặc định chỉ IN lệnh sẽ chạy (không ghi gì lên SQL Server). Thêm -Execute để chạy thật — chỉ khi chủ dự án đã duyệt.

  Kết nối lấy từ biến môi trường mà sqlcmd tự đọc (không ghi vào lệnh, log, file):
    $env:SQLCMDSERVER   = '<máy chủ>,<cổng>'
    $env:SQLCMDUSER     = '<login quản trị>'
    $env:SQLCMDPASSWORD = '<mật khẩu>'
  Bước login cần thêm $env:PT_APP_LOGIN và $env:PT_APP_PASSWORD (xem scripts/01_create_app_login.sql).

  Thứ tự (-Step all): schema -> login -> seed -> procedures.
  Ví dụ:
    powershell -File database/scripts/run-sql.ps1                     # xem trước toàn bộ lệnh
    powershell -File database/scripts/run-sql.ps1 -Step schema -Execute
#>
param(
  [ValidateSet('schema', 'login', 'seed', 'procedures', 'all')]
  [string]$Step = 'all',
  [switch]$Execute
)

$ErrorActionPreference = 'Stop'
$DatabaseName = 'PremixTrack_V3'
$Root = Split-Path -Parent $PSScriptRoot   # thư mục database/

# Kết nối có thể đặt trong database/scripts/.env.sql (mỗi dòng KEY=VALUE, đã bị .gitignore chặn; mẫu: sqlcmd.example.env).
# Biến môi trường đã đặt sẵn trong cửa sổ PowerShell được ưu tiên hơn file.
$EnvFile = Join-Path $PSScriptRoot '.env.sql'
if (Test-Path $EnvFile) {
  foreach ($line in Get-Content $EnvFile -Encoding UTF8) {
    if ($line -match '^\s*(SQLCMDSERVER|SQLCMDUSER|SQLCMDPASSWORD|SQLCMDDBNAME|PT_APP_LOGIN|PT_APP_PASSWORD)\s*=\s*(.*?)\s*$' -and -not [Environment]::GetEnvironmentVariable($Matches[1])) {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"').Trim("'"), 'Process')
    }
  }
}

function Get-StepFiles([string]$name) {
  switch ($name) {
    'schema' { return @(Join-Path $Root 'schema/PremixTrack_V3_Schema.sql') }
    'login' { return @(Join-Path $PSScriptRoot '01_create_app_login.sql') }
    'seed' { return @(Get-ChildItem (Join-Path $Root 'seed') -Filter '*.sql' | Sort-Object Name | ForEach-Object FullName) }
    'procedures' {
      # Kiểu bảng (TVP) trước, rồi từng module theo tên file; bỏ qua thư mục, file bắt đầu bằng "_" ngoài _types.
      $dir = Join-Path $Root 'procedures'
      $types = @(Get-ChildItem (Join-Path $dir '_types') -Filter '*.sql' -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object FullName)
      $procs = @(Get-ChildItem $dir -Recurse -Filter 'usp_*.sql' | Sort-Object FullName | ForEach-Object FullName)
      return $types + $procs
    }
  }
}

foreach ($v in 'SQLCMDSERVER', 'SQLCMDUSER', 'SQLCMDPASSWORD') {
  if ($Execute -and -not [Environment]::GetEnvironmentVariable($v)) { throw "Thiếu biến môi trường $v" }
}
if ($env:SQLCMDDBNAME -and $env:SQLCMDDBNAME -ne $DatabaseName) {
  throw "SQLCMDDBNAME=$($env:SQLCMDDBNAME): bản 3 chỉ chạy trên $DatabaseName (không đụng PremixTrackDB, PremixTrack_DB)"
}
if ($Execute -and ($Step -in 'login', 'all') -and (-not $env:PT_APP_LOGIN -or -not $env:PT_APP_PASSWORD)) {
  throw 'Bước login cần $env:PT_APP_LOGIN và $env:PT_APP_PASSWORD'
}

$steps = if ($Step -eq 'all') { @('schema', 'login', 'seed', 'procedures') } else { @($Step) }
foreach ($s in $steps) {
  $files = @(Get-StepFiles $s)
  if ($files.Count -eq 0) { Write-Host "[$s] không có file"; continue }
  # schema và login tự USE database; seed, procedures chạy trong PremixTrack_V3.
  $db = if ($s -in 'schema', 'login') { 'master' } else { $DatabaseName }
  foreach ($f in $files) {
    $sqlArgs = @('-C', '-b', '-I', '-f', '65001', '-d', $db, '-i', $f)
    Write-Host "[$s] sqlcmd $($sqlArgs -join ' ')"
    if ($Execute) {
      & sqlcmd @sqlArgs
      if ($LASTEXITCODE -ne 0) { throw "sqlcmd lỗi ở $f (mã $LASTEXITCODE) — đã dừng" }
    }
  }
}
if (-not $Execute) { Write-Host 'Chỉ xem trước. Thêm -Execute để chạy thật (cần chủ dự án duyệt).' }
