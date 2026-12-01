#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
jar="$ANDROID_HOME/platforms/android-35/android.jar"
classes="app/build/intermediates/javac/debug/compileDebugJavaWithJavac/classes"
"${JAVA_HOME:+$JAVA_HOME/bin/}javac" -d "$tmp" -cp "$jar:$classes" checks/QuickChecks.java
"${JAVA_HOME:+$JAVA_HOME/bin/}java" -cp "$jar:$classes:$tmp" dev.arrayst.bugclip.QuickChecks
