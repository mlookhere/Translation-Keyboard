# Chinese lexicon decision

## Bundled source

The MVP uses a generated derivative of Rime's `rime-pinyin-simp/pinyin_simp.dict.yaml`, pinned to commit `0c6861ef7420ee780270ca6d993d18d4101049d0`.

Why this source:

- it is already shaped for Simplified-Chinese Pinyin input,
- entries include Pinyin and ranking weights,
- the dictionary is derived from Android Pinyin IME,
- the repository is Apache-2.0 licensed.

The build step keeps the eight highest-weight unique candidates for each normalized Pinyin key, then prepends a deliberately small first-party chat supplement for concrete messaging vocabulary gaps. The runtime file currently contains 39,009 keys generated from 65,125 weighted upstream entries plus that supplement. The keyboard runtime does not depend on Rime itself.

Exact dictionary matches always outrank fallback phrase segmentation. Segmentation is used only when the full Pinyin string has no exact entry.

Licensing and attribution are in `third_party/rime-pinyin-simp/`.

## Rebuild

Download the pinned upstream dictionary, then run:

```bash
python3 tools/build_pinyin_lexicon.py /path/to/pinyin_simp.dict.yaml shared/pinyin_lexicon.tsv \
  --supplement shared/pinyin_chat_supplement.tsv
./tools/sync_pinyin_assets.sh
```

Source SHA-256: `e341598343a0f0f2035bb1aafc34a7f3bb7887deeecb3f60796262aaa2983e6b`

Pinned source:

```text
https://raw.githubusercontent.com/rime/rime-pinyin-simp/0c6861ef7420ee780270ca6d993d18d4101049d0/pinyin_simp.dict.yaml
```

## Sources considered but not bundled

- **Rime Frost / 白霜拼音**: actively maintained and frequency-focused, but GPL-3.0. It is a useful quality benchmark, not a source we merge into this commercial MVP.
- **Rime Ice / 雾凇拼音**: very large and actively maintained, but GPL-3.0. Same decision: benchmark/reference only, no copied dictionary data.
- **Cassotis Lexicon**: current and much broader, with published ranking artifacts, but its repository is CC-BY-SA-4.0 and incorporates multiple attribution/share-alike sources. It is useful as a quality benchmark, not as an MVP bundle dependency.
- **THUOCL** — MIT licensed, human-filtered domain lexicons with document-frequency values. Useful for future topical vocabulary, but it does not directly provide the Pinyin mapping required by this keyboard and its published corpora are mainly from 2008–2017.
- **Fcitx5 Pinyin zh-wiki** — much larger and useful for names/encyclopedic vocabulary, but current distributions are tens of megabytes and carry Wikipedia-derived share-alike licensing obligations. That is unnecessary for the MVP.
- **Rime Luna Pinyin** — broader dictionary, but LGPL licensing and additional conversion/runtime considerations add complexity without solving an MVP requirement that the Apache-licensed source cannot cover.

For M1/M2, better weighted data is preferable to adding a second dictionary engine, user-learning model, fuzzy Pinyin, or a third-party IME framework. Those should only be added if device testing shows a concrete gap.
