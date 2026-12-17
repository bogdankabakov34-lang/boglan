#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ANDROID_DIR="$PROJECT_ROOT/android"
BUILD_DIR="$ANDROID_DIR/build"
OUT_DIR="$PROJECT_ROOT/release"
OUT_APK="$OUT_DIR/ollamacode-android.apk"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
if [ ! -d "$ANDROID_SDK" ]; then
  echo "✗ Android SDK не найден (укажите ANDROID_HOME). Ожидался путь: $ANDROID_SDK" >&2
  exit 1
fi

BUILD_TOOLS_DIR="$(ls -d "$ANDROID_SDK"/build-tools/* 2>/dev/null | sort -V | tail -n 1)"
PLATFORM_DIR="$(ls -d "$ANDROID_SDK"/platforms/android-* 2>/dev/null | sort -V | tail -n 1)"

if [ -z "$BUILD_TOOLS_DIR" ] || [ -z "$PLATFORM_DIR" ]; then
  echo "✗ В Android SDK ($ANDROID_SDK) не найдены build-tools или platforms." >&2
  exit 1
fi

AAPT2="$BUILD_TOOLS_DIR/aapt2"
D8="$BUILD_TOOLS_DIR/d8"
ZIPALIGN="$BUILD_TOOLS_DIR/zipalign"
APKSIGNER="$BUILD_TOOLS_DIR/apksigner"
ANDROID_JAR="$PLATFORM_DIR/android.jar"

VER="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$PROJECT_ROOT/package.json','utf8')).version)")"
VCODE="$(node -e "const [a,b,c]='$VER'.split('.').map(Number); console.log((a||1)*10000 + (b||0)*100 + (c||0));")"

echo "[1/6] Сборка OllamaCode Android APK v${VER} (versionCode=${VCODE})"
echo "      SDK: $ANDROID_SDK | build-tools: $(basename "$BUILD_TOOLS_DIR") | platform: $(basename "$PLATFORM_DIR")"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$OUT_DIR"

echo "[2/6] Компиляция ресурсов Android (aapt2)..."
"$AAPT2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/res.zip"
"$AAPT2" link \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -A "$ANDROID_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  --version-name "$VER" \
  --version-code "$VCODE" \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/res.zip"

echo "[3/6] Компиляция Java-кода (javac --release 11)..."
JAVA_FILES=()
while IFS= read -r f; do JAVA_FILES+=("$f"); done < <(find "$ANDROID_DIR/src" "$BUILD_DIR/gen" -name "*.java")
javac --release 11 -encoding UTF-8 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/classes" "${JAVA_FILES[@]}"

echo "[4/6] Конвертация в DEX (d8 min-api 24)..."
CLASS_FILES=()
while IFS= read -r f; do CLASS_FILES+=("$f"); done < <(find "$BUILD_DIR/classes" -name "*.class")
"$D8" --min-api 24 --lib "$ANDROID_JAR" --output "$BUILD_DIR/dex" "${CLASS_FILES[@]}"

echo "[5/6] Упаковка classes.dex и выравнивание (zipalign)..."
python3 - "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/dex/classes.dex" <<'PYEOF'
import sys, zipfile
apk_path, dex_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk_path, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex_path, 'classes.dex')
PYEOF
"$ZIPALIGN" -f -p 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "[6/6] Подпись APK v1+v2+v3 (apksigner)..."
KEYSTORE="${ANDROID_KEYSTORE:-$BUILD_DIR/ollamacode-release.jks}"
KEY_PASS="${ANDROID_KEYSTORE_PASS:-ollamacode150}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-ollamacode}"

if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=OllamaCode, OU=Mobile, O=OllamaCode, L=World, C=US" >/dev/null 2>&1
fi

"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --ks-key-alias "$KEY_ALIAS" \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

"$APKSIGNER" verify --verbose "$OUT_APK"
"$AAPT2" dump badging "$OUT_APK" | head -n 10

SHA="$(sha256sum "$OUT_APK" | awk '{print $1}')"
SIZE="$(ls -lh "$OUT_APK" | awk '{print $5}')"
echo ""
echo "✓ Готово: $OUT_APK ($SIZE)"
echo "  SHA-256: $SHA"
