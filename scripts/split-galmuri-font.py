"""Galmuri11 원본 WOFF2를 글자 묶음별 WOFF2와 @font-face 규칙으로 나눈다.

브라우저는 unicode-range가 화면 글자와 겹치는 파일만 내려받는다. 원본 한 벌(약 660KiB)을
통째로 받지 않도록 자주 쓰는 한글(KS X 1001 2,350자)을 나머지 한글과 분리한다.

범위가 겹치면 나중에 선언한 규칙을 먼저 쓰므로, 흩어진 글자를 가진 묶음(기호·한자·나머지
한글)은 블록 단위 범위로 먼저 선언하고 정확한 범위를 가진 묶음을 뒤에 선언해 CSS를 줄인다.

사용법 (fonttools, brotli 필요):
  python scripts/split-galmuri-font.py <원본 디렉터리> apps/web/public/fonts/galmuri
출력한 @font-face 규칙은 apps/web/src/components/game/beat-jev-game.module.css에 붙여 넣는다.
"""

import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

WEIGHTS = {"galmuri11": 400, "galmuri11-bold": 700}


def common_hangul() -> set[int]:
    syllables = set()
    for lead in range(0xB0, 0xC9):
        for trail in range(0xA1, 0xFF):
            syllables.add(ord(bytes([lead, trail]).decode("euc_kr")))
    return syllables


COMMON_HANGUL = common_hangul()


def slice_name(codepoint: int) -> str:
    if codepoint < 0x0250 or 0x2000 <= codepoint < 0x2070 or codepoint == 0x20A9:
        return "latin"
    if codepoint in COMMON_HANGUL or 0x3130 <= codepoint < 0x3190:
        return "hangul-common"
    if 0xAC00 <= codepoint <= 0xD7A3 or 0x1100 <= codepoint < 0x1200:
        return "hangul-extended"
    if 0x3000 <= codepoint < 0x3100 or 0xFF00 <= codepoint <= 0xFFEF:
        return "kana"
    if 0x3400 <= codepoint <= 0x9FFF or 0xF900 <= codepoint <= 0xFAFF:
        return "kanji"
    return "symbols"


# 선언 순서(뒤에 올수록 우선)와 묶음별로 이어 붙여도 되는 글자 간격.
SLICE_ORDER = ["symbols", "kanji", "hangul-extended", "kana", "latin", "hangul-common"]
MERGE_GAP = {"symbols": 0x400, "kanji": 0x400, "hangul-extended": 0x400}


def unicode_range(codepoints: list[int], merge_gap: int = 1) -> str:
    ranges = []
    start = previous = codepoints[0]
    for codepoint in codepoints[1:] + [None]:
        if codepoint is not None and codepoint - previous <= merge_gap:
            previous = codepoint
            continue
        ranges.append(f"U+{start:X}" if start == previous else f"U+{start:X}-{previous:X}")
        if codepoint is not None:
            start = previous = codepoint
    return ", ".join(ranges)


def main(source_dir: Path, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    for family, weight in WEIGHTS.items():
        source = source_dir / f"{family}.woff2"
        slices: dict[str, list[int]] = {}
        for codepoint in sorted(TTFont(source).getBestCmap()):
            slices.setdefault(slice_name(codepoint), []).append(codepoint)
        for name in SLICE_ORDER:
            codepoints = slices.get(name)
            if not codepoints:
                continue
            options = subset.Options()
            options.flavor = "woff2"
            options.layout_features = ["*"]
            options.name_IDs = ["*"]
            options.notdef_outline = True
            font = subset.load_font(str(source), options)
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=codepoints)
            subsetter.subset(font)
            target = output_dir / f"{family}-{name}.woff2"
            subset.save_font(font, str(target), options)
            print(
                "@font-face {\n"
                '  font-family: "Jev Pixel";\n'
                f'  src: url("/fonts/galmuri/{target.name}") format("woff2");\n'
                f"  font-weight: {weight};\n"
                "  font-display: swap;\n"
                f"  unicode-range: {unicode_range(codepoints, MERGE_GAP.get(name, 1))};\n"
                "}\n"
            )
            print(f"{target.name}: {len(codepoints)}자, {target.stat().st_size} bytes", file=sys.stderr)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
