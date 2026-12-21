# Compila la app de Android con los archivos web actuales. Uso: .\android\compilar.ps1  ->  android\salida\MiCalendario.apk
param([string]$Tools = "$env:USERPROFILE\android-tools")
$ErrorActionPreference = 'Stop'
$a = $PSScriptRoot; $web = Split-Path $a; $o = "$a\salida"
$jdk = (Get-ChildItem "$Tools\jdk" -Directory | Select-Object -First 1).FullName
$bt = (Get-ChildItem "$Tools\build-tools" -Recurse -Filter aapt2.exe | Select-Object -First 1).DirectoryName
$jar = (Get-ChildItem "$Tools\platform" -Recurse -Filter android.jar | Select-Object -First 1).FullName
function Run($exe) { & $exe @args; if ($LASTEXITCODE) { throw "Ha fallado $(Split-Path $exe -Leaf)" } }
if (Test-Path $o) { Remove-Item $o -Recurse -Force }
New-Item -ItemType Directory "$o\web", "$o\clases" | Out-Null
'index.html', 'style.css', 'mobile.css', 'mobile.js', 'app.js', 'config.js', 'icon.svg' | ForEach-Object { Copy-Item "$web\$_" "$o\web" }
$ver = [int](git -C $web rev-list --count HEAD)
Run "$bt\aapt2.exe" compile --dir "$a\res" -o "$o\res.zip"
Run "$bt\aapt2.exe" link -o "$o\base.apk" -I $jar --manifest "$a\AndroidManifest.xml" -A "$o\web" --java "$o\gen" --min-sdk-version 31 --target-sdk-version 35 --version-code $ver --version-name "1.$ver" "$o\res.zip"
$src = Get-ChildItem "$a\src", "$o\gen" -Recurse -Filter *.java | ForEach-Object FullName
Run "$jdk\bin\javac.exe" -nowarn -encoding UTF-8 --release 11 -classpath $jar -d "$o\clases" $src
Run "$jdk\bin\jar.exe" cf "$o\clases.jar" -C "$o\clases" .
Run "$jdk\bin\java.exe" -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 31 --lib $jar --output $o "$o\clases.jar"
Run "$jdk\bin\jar.exe" uf "$o\base.apk" -C $o classes.dex
Run "$bt\zipalign.exe" -f 4 "$o\base.apk" "$o\alineado.apk"
# La firma vive fuera del repositorio: sin ella no se pueden instalar actualizaciones encima
$ks = "$Tools\firma.jks"; $pw = "$Tools\firma.txt"
if (-not (Test-Path $ks)) {
  [IO.File]::WriteAllText($pw, [guid]::NewGuid().ToString('N'))
  Run "$jdk\bin\keytool.exe" -genkeypair -keystore $ks '-storepass:file' $pw -alias app -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Mi Calendario'
}
Run "$jdk\bin\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks $ks --ks-pass "file:$pw" --out "$o\MiCalendario.apk" "$o\alineado.apk"
Get-Item "$o\MiCalendario.apk" | Select-Object Name, Length
