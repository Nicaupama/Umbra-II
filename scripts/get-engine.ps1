$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$rels = Invoke-RestMethod 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=30' -Headers @{ 'User-Agent' = 'umbra' }
$a = $rels | ForEach-Object { $_.assets } | Where-Object { $_.name -like '*bin-win-cpu-x64*.zip' } | Select-Object -First 1
if (-not $a) { throw 'Archive Windows de llama.cpp introuvable' }
$tmp = Join-Path $env:TEMP 'umbra-engine'
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
New-Item $tmp -ItemType Directory | Out-Null
$zip = Join-Path $tmp 'engine.zip'
Invoke-WebRequest $a.browser_download_url -OutFile $zip
Expand-Archive $zip -DestinationPath (Join-Path $tmp 'x')
New-Item bin -ItemType Directory -Force | Out-Null
Get-ChildItem (Join-Path $tmp 'x') -Recurse -Include *.exe, *.dll | Copy-Item -Destination bin -Force
if (-not (Test-Path 'bin\llama-server.exe')) { throw 'llama-server.exe absent de l archive' }
