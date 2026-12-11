#!/usr/bin/env python3
import argparse
from collections import defaultdict
from pathlib import Path

MAX_CANDIDATES = 8
SOURCE_REV = "0c6861ef7420ee780270ca6d993d18d4101049d0"


def normalize(value: str) -> str:
    return value.lower().replace(" ", "").replace("'", "")


def read_supplement(path: Path | None) -> dict[str, list[str]]:
    if path is None:
        return {}
    values: dict[str, list[str]] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        if not raw or raw.startswith("#") or "\t" not in raw:
            continue
        key, candidates = raw.split("\t", 1)
        normalized = normalize(key)
        items = [value for value in candidates.split() if value]
        if normalized and items:
            values[normalized] = items
    return values


def build(source: Path, output: Path, supplement: Path | None = None) -> tuple[int, int]:
    grouped: dict[str, list[tuple[int, int, str]]] = defaultdict(list)
    sequence = 0

    for raw in source.read_text(encoding="utf-8").splitlines():
        if not raw or raw.startswith("#") or raw in {"---", "..."}:
            continue
        parts = raw.split("\t")
        if len(parts) != 3:
            continue
        word, pinyin, weight = (part.strip() for part in parts)
        key = normalize(pinyin)
        if not word or not key:
            continue
        try:
            score = int(weight.rstrip("%"))
        except ValueError:
            continue
        grouped[key].append((score, -sequence, word))
        sequence += 1

    supplements = read_supplement(supplement)
    keys = sorted(set(grouped) | set(supplements))
    lines = [
        f"# Derived from rime/rime-pinyin-simp @ {SOURCE_REV} (Apache-2.0).",
        "# Includes the first-party MVP chat supplement; see docs/CHINESE_LEXICON.md.",
    ]
    for key in keys:
        ranked = [word for _, _, word in sorted(grouped.get(key, []), reverse=True)]
        candidates: list[str] = []
        for word in supplements.get(key, []) + ranked:
            if word not in candidates:
                candidates.append(word)
            if len(candidates) == MAX_CANDIDATES:
                break
        if candidates:
            lines.append(f"{key}\t{' '.join(candidates)}")

    output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return sequence, len(keys)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the runtime Pinyin lexicon from the pinned Rime dictionary.")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--supplement", type=Path)
    args = parser.parse_args()
    entries, keys = build(args.source, args.output, args.supplement)
    print(f"Built {keys} Pinyin keys from {entries} weighted entries -> {args.output}")


if __name__ == "__main__":
    main()
