#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
APP_VERSION="$(node -p "require('./app.json').expo.version")"
APP_VERSION_CODE="$(node -p "require('./app.json').expo.android.versionCode")"
ARTIFACT_DIR="$ROOT_DIR/artifacts/v${APP_VERSION}"

required=(ANDROID_RELEASE_STORE_FILE ANDROID_RELEASE_STORE_PASSWORD ANDROID_RELEASE_KEY_ALIAS ANDROID_RELEASE_KEY_PASSWORD)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    printf 'Missing required release signing environment variable: %s\n' "$name" >&2
    exit 2
  fi
done

if [[ ! -f "$ANDROID_RELEASE_STORE_FILE" ]]; then
  printf 'Release keystore does not exist.\n' >&2
  exit 2
fi
if [[ ! -f "$ROOT_DIR/.env.local" ]]; then
  printf 'Missing .env.local; refusing to build without the project configuration.\n' >&2
  exit 2
fi
if ! command -v apksigner >/dev/null 2>&1; then
  printf 'apksigner is required to verify the final release signature.\n' >&2
  exit 2
fi
if ! command -v keytool >/dev/null 2>&1 || ! command -v openssl >/dev/null 2>&1; then
  printf 'keytool and openssl are required to verify the release certificate.\n' >&2
  exit 2
fi

# Expo CLI reads EXPO_PUBLIC_* from .env.local during export:embed. Do not print
# the environment or the signing credentials in logs.
mkdir -p "$ROOT_DIR/artifacts"
mkdir -p "$ARTIFACT_DIR"
rm -f "$ARTIFACT_DIR/app-release.apk" "$ARTIFACT_DIR/app-release.sha256" "$ARTIFACT_DIR/app-release.apksigner.txt" "$ARTIFACT_DIR/app-release.metadata.txt"

(
  cd "$ROOT_DIR/android"
  ./gradlew --no-daemon --stacktrace assembleRelease
)

APK="$ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "$APK" ]]; then
  printf 'Gradle completed but APK was not found.\n' >&2
  exit 1
fi

# Keep all certificate inspection output outside the repository and outside the
# release artifact directory. The trap removes it even when verification fails.
VERIFY_DIR="$(mktemp -d "${TMPDIR:-/tmp}/parental-control-signing.XXXXXX")"
trap 'rm -rf "$VERIFY_DIR"' EXIT

if ! keytool -exportcert -rfc -noprompt \
    -keystore "$ANDROID_RELEASE_STORE_FILE" \
    -storepass:env ANDROID_RELEASE_STORE_PASSWORD \
    -alias "$ANDROID_RELEASE_KEY_ALIAS" \
    -file "$VERIFY_DIR/expected.pem" \
    >/dev/null 2>"$VERIFY_DIR/keytool.stderr"; then
  printf 'Unable to read the expected release certificate from the configured keystore.\n' >&2
  exit 1
fi

expected_digest="$(openssl x509 -in "$VERIFY_DIR/expected.pem" -outform DER 2>"$VERIFY_DIR/openssl.stderr" | sha256sum | awk '{print tolower($1)}')"
if [[ ! "$expected_digest" =~ ^[0-9a-f]{64}$ ]]; then
  printf 'Unable to calculate the expected release certificate fingerprint.\n' >&2
  exit 1
fi

if ! apksigner verify --verbose --print-certs "$APK" >"$VERIFY_DIR/apksigner.txt" 2>"$VERIFY_DIR/apksigner.stderr"; then
  printf 'The release APK signature could not be verified.\n' >&2
  exit 1
fi

apk_digest="$(awk '/certificate SHA-256 digest:/ {gsub(/:/, "", $NF); print tolower($NF); exit}' "$VERIFY_DIR/apksigner.txt")"
if [[ ! "$apk_digest" =~ ^[0-9a-f]{64}$ ]]; then
  printf 'The release APK did not expose a valid SHA-256 signing certificate fingerprint.\n' >&2
  exit 1
fi

if [[ "$apk_digest" != "$expected_digest" ]]; then
  printf 'Release APK certificate does not match the configured release keystore.\n' >&2
  exit 1
fi

# The expected release certificate must not be the generated Android debug
# certificate, even if a misconfigured keystore happens to reuse that alias.
if [[ -f "$ROOT_DIR/android/app/debug.keystore" ]]; then
  debug_digest="$(keytool -exportcert -rfc -noprompt \
    -keystore "$ROOT_DIR/android/app/debug.keystore" \
    -storepass android -alias androiddebugkey -keypass android \
    -file "$VERIFY_DIR/debug.pem" 2>"$VERIFY_DIR/debug-keytool.stderr" \
    && openssl x509 -in "$VERIFY_DIR/debug.pem" -outform DER 2>"$VERIFY_DIR/debug-openssl.stderr" \
    | sha256sum | awk '{print tolower($1)}' || true)"
  if [[ "$apk_digest" == "$debug_digest" ]]; then
    printf 'Release APK is signed with the Android debug certificate.\n' >&2
    exit 1
  fi
fi

cp "$APK" "$ARTIFACT_DIR/app-release.apk"
sha256sum "$ARTIFACT_DIR/app-release.apk" > "$ARTIFACT_DIR/app-release.sha256"
cp "$VERIFY_DIR/apksigner.txt" "$ARTIFACT_DIR/app-release.apksigner.txt"
{
  printf 'applicationId=com.parentalcontrol.family\n'
  printf 'versionName=%s\n' "$APP_VERSION"
  printf 'versionCode=%s\n' "$APP_VERSION_CODE"
  printf 'apk=%s\n' "$ARTIFACT_DIR/app-release.apk"
  printf 'sha256_file=%s\n' "$ARTIFACT_DIR/app-release.sha256"
  printf 'keystore_path=%s\n' "$ANDROID_RELEASE_STORE_FILE"
  printf 'key_alias=%s\n' "$ANDROID_RELEASE_KEY_ALIAS"
  printf 'certificate_sha256=%s\n' "$apk_digest"
} > "$ARTIFACT_DIR/app-release.metadata.txt"
printf 'Release APK built and verified: %s\n' "$ARTIFACT_DIR/app-release.apk"
