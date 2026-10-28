<#
.SYNOPSIS
    把框架仓 elpis 同步到 elpis-demo 的 node_modules/elpis（file: 依赖的拷贝模式）。

.DESCRIPTION
    为什么需要这个脚本：
      demo 用 "elpis": "file:../elpis"，且 .npmrc 里 install-links=true ——
      npm 会把框架**复制**一份到 node_modules/elpis，而不是建软链。
      复制模式下 npm 只看 package-lock 与目录是否存在：
        拷贝在 + 锁没变  → "up to date"，**不会**重新复制
        删掉拷贝         → 强制从源码重新复制（实测 2 秒）
      所以"改完框架再 npm install 没反应"不是 npm 坏了，是它认为没什么要做的。

    本脚本做的事：
      1. 算框架侧的指纹（index.js / package.json 内容哈希 + dist 全部文件的路径/大小/时间）
      2. 与上次同步时记下的指纹比对；一致且拷贝存在 → 直接跳过（约 0.1 秒）
      3. 不一致时：
         a. 若 src/ 比 dist/ 新（或 dist 不存在）→ 先在框架仓跑 npm run build
         b. 删掉 node_modules/elpis
         c. npm install（保留 package-lock，只补这一个包）
         d. 记下新指纹
      4. 最后核对拷贝里 dist/main.js 是否存在，给出结论

.PARAMETER Force
    忽略指纹，强制重同步一次。

.PARAMETER NoBuild
    不自动构建框架（若 dist 过期只警告，不代劳）。

.PARAMETER Quiet
    只在出错或最终结论时输出（适合挂在 predev 钩子上）。

.EXAMPLE
    npm run sync:elpis
    .\scripts\sync-elpis.ps1 -Force
#>
[CmdletBinding()]
param(
    [switch]$Force,
    [switch]$NoBuild,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'

$demoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$elpisRoot = (Resolve-Path (Join-Path $demoRoot '..\elpis')).Path
$copyDir = Join-Path $demoRoot 'node_modules\elpis'
$stampPath = Join-Path $demoRoot 'node_modules\.elpis-sync-stamp.json'

function Say([string]$msg) {
    if (-not $Quiet) { Write-Host "[sync-elpis] $msg" }
}
function SayAlways([string]$msg) {
    Write-Host "[sync-elpis] $msg"
}

if (-not (Test-Path (Join-Path $elpisRoot 'package.json'))) {
    SayAlways "找不到框架仓: $elpisRoot"
    exit 1
}

# ── 指纹：只用 mtime+size 描述 dist（快），内容哈希描述 index.js / package.json（准）──
function Get-Fingerprint {
    $parts = New-Object System.Collections.Generic.List[string]

    foreach ($f in @('index.js', 'package.json')) {
        $p = Join-Path $elpisRoot $f
        if (Test-Path $p) {
            $parts.Add("$f|" + (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash)
        } else {
            $parts.Add("$f|MISSING")
        }
    }

    $dist = Join-Path $elpisRoot 'dist'
    if (Test-Path $dist) {
        $files = Get-ChildItem $dist -Recurse -File | Sort-Object FullName
        $parts.Add("dist.count|$($files.Count)")
        foreach ($file in $files) {
            $rel = $file.FullName.Substring($dist.Length + 1)
            $parts.Add("$rel|$($file.Length)|$($file.LastWriteTimeUtc.Ticks)")
        }
    } else {
        $parts.Add('dist|MISSING')
    }

    return ($parts -join "`n")
}

function Get-SavedFingerprint {
    if (-not (Test-Path $stampPath)) { return $null }
    try {
        return (Get-Content -LiteralPath $stampPath -Raw -Encoding UTF8).Trim()
    } catch {
        return $null
    }
}

function Save-Fingerprint([string]$value) {
    $dir = Split-Path $stampPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.File]::WriteAllText($stampPath, $value, (New-Object System.Text.UTF8Encoding $false))
}

# ── 判断框架 dist 是否落后于 src ──
function Test-DistStale {
    $dist = Join-Path $elpisRoot 'dist'
    $src = Join-Path $elpisRoot 'src'
    if (-not (Test-Path $dist)) { return $true }
    if (-not (Test-Path $src)) { return $false }

    $newestSrc = (Get-ChildItem $src -Recurse -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1).LastWriteTimeUtc
    $newestDist = (Get-ChildItem $dist -Recurse -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1).LastWriteTimeUtc

    if ($null -eq $newestDist) { return $true }
    return ($newestSrc -gt $newestDist)
}

# ── 主流程 ──
$current = Get-Fingerprint
$saved = Get-SavedFingerprint
$copyExists = Test-Path (Join-Path $copyDir 'package.json')

# dist 落后于 src 时必须视为"有变化"，否则会漏掉这种情况：
#   改了 src/ 但还没 build → dist 指纹没变 → 走快速路径跳过 → 永远不同步。
# 所以判定条件里必须显式带上 Test-DistStale。
$distStale = Test-DistStale

if (-not $Force -and $copyExists -and $saved -eq $current -and -not $distStale) {
    Say '框架无变化，跳过同步（快速路径）'
    exit 0
}

if (-not $Force -and -not $copyExists) {
    Say 'demo 里还没有 elpis 拷贝，开始同步'
} elseif ($Force) {
    Say '指定 -Force，强制重新同步'
} elseif ($distStale) {
    Say '检测到框架 src 比 dist 新（或 dist 缺失），需要先构建再同步'
} else {
    Say '检测到框架有变化，开始同步'
}

# a. dist 过期就先构建
if ($distStale) {
    if ($NoBuild) {
        SayAlways '警告：框架 dist 比 src 旧，但指定了 -NoBuild，跳过构建（可能同步到旧产物）'
    } else {
        Say '框架 dist 落后于 src，先执行 npm run build'
        Push-Location $elpisRoot
        try {
            $buildOut = npm run build 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) {
                SayAlways "框架构建失败："
                ($buildOut -split "`n" | Select-Object -Last 15) | ForEach-Object { Write-Host "    $_" }
                exit 1
            }
            Say '框架构建完成'
        } finally {
            Pop-Location
        }
    }
}

# b. 删掉旧拷贝（这是让 npm 真正重装的关键）
if (Test-Path $copyDir) {
    Say '删除旧拷贝 node_modules/elpis'
    Remove-Item -LiteralPath $copyDir -Recurse -Force
}

# c. 重新安装（保留 package-lock，只补这一个包）
Say 'npm install（只补 elpis 这一个包）'
Push-Location $demoRoot
try {
    $installOut = npm install --no-audit --no-fund 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
        SayAlways 'npm install 失败：'
        ($installOut -split "`n" | Select-Object -Last 15) | ForEach-Object { Write-Host "    $_" }
        exit 1
    }
} finally {
    Pop-Location
}

# d. 核对结果 + 记录指纹
$okMain = Test-Path (Join-Path $copyDir 'dist\main.js')
if (-not $okMain) {
    SayAlways '同步后仍缺少 dist/main.js —— 框架可能没构建成功'
    exit 1
}

Save-Fingerprint (Get-Fingerprint)

$copyTime = (Get-Item (Join-Path $copyDir 'index.js')).LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
$distFiles = (Get-ChildItem (Join-Path $copyDir 'dist') -Recurse -File -Filter '*.js').Count
SayAlways "同步完成：dist/main.js 已就位，拷贝时间 $copyTime，dist 内 $distFiles 个 js"
