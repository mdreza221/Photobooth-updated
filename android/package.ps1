param([string]$Sdk = $env:ANDROID_HOME, [string]$Version = '1.0.19')

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$buildTools = Join-Path $Sdk 'build-tools/35.0.0'
$platform = Join-Path $Sdk 'platforms/android-35/android.jar'
if (-not (Test-Path -LiteralPath $platform) -or -not (Test-Path -LiteralPath (Join-Path $buildTools 'aapt2.exe'))) {
    throw 'Install Android SDK platform 35 and build-tools 35.0.0, then pass their SDK root with -Sdk.'
}

function Invoke-BuildTool($Executable, [string[]]$Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE." }
}

$stage = Join-Path $project 'android-dist'
$res = Join-Path $stage 'res/drawable'
$classes = Join-Path $stage 'app-classes'
$verification = Join-Path $stage 'verification-classes'
$dex = Join-Path $stage 'dex'
$release = Join-Path $project 'release'
$versionParts = $Version.Split('.')
$versionCode = [int]$versionParts[0] * 10000 + [int]$versionParts[1] * 100 + [int]$versionParts[2]
$apk = Join-Path $release "Skitto-Photo-Booth-$Version-Android.apk"

Push-Location $project
$previousFixedMode = $env:VITE_FIXED_BUILD
try {
    New-Item -ItemType Directory -Force -Path $res, $classes, $verification, $dex, $release | Out-Null
    $env:VITE_FIXED_BUILD = 'true'
    Invoke-BuildTool 'npm.cmd' @('exec', '--', 'vite', 'build', '--outDir', 'android-dist/assets/web')
    Copy-Item -LiteralPath 'public/branding/skitto-app-icon.png' -Destination (Join-Path $res 'skitto.png') -Force

    $resources = Join-Path $stage 'resources.zip'
    $unsigned = Join-Path $stage 'unsigned.apk'
    $aligned = Join-Path $stage 'aligned.apk'
    $classJar = Join-Path $stage 'classes.jar'
    $aapt = Join-Path $buildTools 'aapt2.exe'
    Invoke-BuildTool $aapt @('compile', '--dir', (Split-Path -Parent $res), '-o', $resources)
    Invoke-BuildTool $aapt @('link', '-I', $platform, '--manifest', 'android/AndroidManifest.xml',
        '--min-sdk-version', '29', '--target-sdk-version', '34',
        '--version-code', "$versionCode", '--version-name', $Version, '-o', $unsigned, $resources)
    Invoke-BuildTool 'javac' @('-encoding', 'UTF-8', '--release', '8', '-classpath', $platform, '-d', $classes,
        'android/src/MainActivity.java', 'android/src/BoothAssets.java')
    Invoke-BuildTool 'jar' @('cf', $classJar, '-C', $classes, '.')
    Invoke-BuildTool (Join-Path $buildTools 'd8.bat') @('--lib', $platform, '--min-api', '29', '--output', $dex, $classJar)
    # AAPT2 on Windows can write backslashes in asset ZIP entries. jar adds the tree with forward slashes.
    Invoke-BuildTool 'jar' @('ufM', $unsigned, '-C', $stage, 'assets', '-C', $dex, 'classes.dex')
    Invoke-BuildTool (Join-Path $buildTools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)

    $androidHome = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.android'
    New-Item -ItemType Directory -Force -Path $androidHome | Out-Null
    $key = Join-Path $androidHome 'debug.keystore'
    if (-not (Test-Path -LiteralPath $key)) {
        Invoke-BuildTool 'keytool' @('-genkeypair', '-keystore', $key, '-alias', 'androiddebugkey',
            '-storepass', 'android', '-keypass', 'android', '-dname', 'CN=Android Debug,O=Android,C=US',
            '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000')
    }
    $signer = Join-Path $buildTools 'apksigner.bat'
    Invoke-BuildTool $signer @('sign', '--ks', $key, '--ks-key-alias', 'androiddebugkey',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--v4-signing-enabled', 'false', '--out', $apk, $aligned)
    Invoke-BuildTool $signer @('verify', '--verbose', $apk)
    Invoke-BuildTool 'javac' @('-classpath', $classes, '-d', $verification, 'android/tools/VerifyBoothAssets.java')
    Invoke-BuildTool 'java' @('-classpath', "$classes;$verification", 'com.skitto.photobooth.VerifyBoothAssets', $apk)
    Get-Item -LiteralPath $apk | Select-Object FullName, Length
} finally {
    $env:VITE_FIXED_BUILD = $previousFixedMode
    Pop-Location
}
