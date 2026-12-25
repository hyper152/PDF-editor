$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$cache='.AGENTS/tmp/native'
$out='dist/PDFEditor'
$native="$cache/build/native"
$compiler='D:\dev\mingw64\bin\g++.exe'
if(!(Test-Path $compiler)){$compiler=(Get-Command g++.exe).Source}
New-Item -ItemType Directory -Force $cache,"$out/www/mu" | Out-Null
function Expand-VerifiedArchive($name,$url,$hash){
    $path="$cache/$name"
    if(!(Test-Path $path)){Invoke-WebRequest $url -OutFile $path}
    if((Get-FileHash $path).Hash -ne $hash){throw "Checksum failed: $name"}
    tar.exe -xf $path -C $cache
    if($LASTEXITCODE){throw "Cannot extract $name"}
}
Expand-VerifiedArchive sdk.zip 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'
Expand-VerifiedArchive mu.tgz 'https://registry.npmjs.org/mupdf/-/mupdf-1.28.6.tgz' '5E9B53AF1DA46BEE94FD903D22576C93A52B7BC0CEC888CA0E39DBB34C836800'
& $compiler -std=c++17 -O2 -s -municode -mwindows -static -I "$native/include" desktop/main.cpp "$native/x64/WebView2Loader.dll" -lole32 -luuid -lshell32 -o "PDFEditor.exe"
if($LASTEXITCODE){throw 'Compilation failed'}
Copy-Item "$native/x64/WebView2Loader.dll" .
Copy-Item "$cache/LICENSE.txt","$cache/NOTICE.txt" $out
Copy-Item "$cache/package/LICENSE" "$out/MuPDF-LICENSE.txt"
Copy-Item index.html,style.css,app.js,desktop/redact.js,vendor "$out/www" -Recurse -Force
foreach($file in 'mupdf.js','mupdf-wasm.js','mupdf-wasm.wasm'){
    Copy-Item "$cache/package/dist/$file" "$out/www/mu"
}
