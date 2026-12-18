#!/usr/bin/env bash
set -euo pipefail
PACKAGE=com.seferi.fleet
mkdir -p dist
capture() {
  adb logcat -d -b crash > dist/startup-crash.log || true
  adb logcat -d -t 2000 > dist/startup-logcat.log || true
  adb shell dumpsys activity activities > dist/startup-activities.txt || true
  adb exec-out screencap -p > dist/startup-screen.png || true
}
trap capture EXIT
adb devices
adb install -r dist/SEFERI-STARTUP-SMOKE-X86_64.apk
adb logcat -c
adb shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1
resumed=false
for attempt in $(seq 1 18); do
  adb shell dumpsys activity activities > dist/startup-activities.txt
  if grep -E '(mResumedActivity|topResumedActivity).*com\.seferi\.fleet/' dist/startup-activities.txt; then
    resumed=true
    break
  fi
  sleep 5
done
test "$resumed" = true
sleep 25
pid="$(adb shell pidof "$PACKAGE" | tr -d '\r' || true)"
test -n "$pid"
adb logcat -d -b crash > dist/startup-crash.log
if grep -q "Process: $PACKAGE," dist/startup-crash.log; then
  cat dist/startup-crash.log
  exit 1
fi
adb shell dumpsys activity activities > dist/startup-activities.txt
grep -E '(mResumedActivity|topResumedActivity).*com\.seferi\.fleet/' dist/startup-activities.txt
echo "SEFERI stayed alive and resumed for 25 seconds after launch."
