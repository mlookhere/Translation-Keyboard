#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cp "$ROOT/shared/pinyin_lexicon.tsv" "$ROOT/android/app/src/main/assets/pinyin_lexicon.tsv"
cp "$ROOT/shared/pinyin_lexicon.tsv" "$ROOT/ios/CorePackage/Sources/KeyboardCore/Resources/pinyin_lexicon.tsv"
echo "Synced shared/pinyin_lexicon.tsv to iOS and Android resources."
