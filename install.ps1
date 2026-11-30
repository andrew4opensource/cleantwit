param([switch]$CliOnly)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Step($text) { Write-Host $text -ForegroundColor Cyan }
function Ok($text) { Write-Host "  ok  $text" -ForegroundColor Green }
function Warn($text) { Write-Host "  !   $text" -ForegroundColor Yellow }

Step "1. Python tooling (uv)"
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    Warn "uv is not installed. It manages Python and cleantwit's dependencies."
    $reply = Read-Host "  Install uv now from https://astral.sh/uv? [y/N]"
    if ($reply -notmatch '^[Yy]') { throw "uv is required. See https://docs.astral.sh/uv/getting-started/installation/" }
    powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
    $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
}
Ok "uv $(uv --version)"

Step "2. cleantwit CLI"
uv sync --project cli --quiet
uv tool install --editable .\cli --force --quiet
Ok "installed the cleantwit command"

if (-not $CliOnly) {
    Step "3. Web UI (Node.js + pnpm)"
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw "Node.js 20+ is required for the web UI. Install it from https://nodejs.org or rerun with -CliOnly."
    }
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { corepack enable pnpm }
    pnpm -C web install --frozen-lockfile --silent
    pnpm -C web build | Out-Null
    Ok "built the web UI"
}

Step "4. Chrome"
$chrome = uv run --project cli --quiet python -c "from cleantwit.chrome import find_chrome; print(find_chrome() or '')"
if ($chrome) { Ok "found $chrome" } else { Warn "Chrome or Edge not found. Set CLEANTWIT_CHROME to the browser's .exe path." }

Write-Host ""
Step "Done. Next steps:"
if (-not $CliOnly) { Write-Host "  cleantwit ui        open the web UI" }
Write-Host "  cleantwit chrome    start the browser with remote debugging, then log into x.com"
Write-Host "  cleantwit doctor    check everything is connected"
