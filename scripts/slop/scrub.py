"""
Deterministic slop scrubber — independent of the Next.js runtime and of any LLM.

Mirrors apps/web/lib/slop-scrub.ts for the safe, model-free rewrites.
"""

from __future__ import annotations

import re

from score import (
    BANNED_PHRASES,
    CLOSING_RECAP_OPENERS,
    FAUX_INSIGHT,
    SLOP_WORDS,
    fold_apostrophes,
    split_sentences,
)


def tidy_spacing(text: str) -> str:
    text = re.sub(r"[^\S\n]{2,}", " ", text)
    text = re.sub(r"[^\S\n]+([,.!?;:])", r"\1", text)
    text = re.sub(r",\s*,", ",", text)
    text = re.sub(r"[^\S\n]+$", "", text, flags=re.M)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def strip_wrappers(text: str) -> str:
    out = text.strip()
    fence = re.match(r"^```(?:\w+)?\s*\n?([\s\S]*?)\n?```$", out)
    if fence:
        out = fence.group(1).strip()
    if out.startswith('"""') and out.endswith('"""') and len(out) > 6:
        out = out[3:-3].strip()
    return out


def strip_hashtags(text: str) -> str:
    return tidy_spacing(re.sub(r"(^|\s)#[\w]+", r"\1", text, flags=re.UNICODE))


def strip_phrases(text: str, phrases: list[str]) -> str:
    out = fold_apostrophes(text)
    ordered = sorted((p.strip() for p in phrases if p and p.strip()), key=len, reverse=True)
    for phrase in ordered:
        pattern = re.compile(rf"\b{re.escape(fold_apostrophes(phrase))}\b", re.I)
        out = pattern.sub("", out)
    return tidy_spacing(out)


def strip_faux_insight_openers(text: str) -> str:
    out = fold_apostrophes(text)
    for opener in sorted(FAUX_INSIGHT, key=len, reverse=True):
        escaped = re.escape(fold_apostrophes(opener))
        lead_in = re.compile(rf"(?:^|[\n.!?]\s*)(?:{escaped})\s*[:：,]\s*", re.I)

        def _lead(m: re.Match[str]) -> str:
            if m.start() == 0:
                return ""
            return "\n" if m.group(0).startswith("\n") else ". "

        out = lead_in.sub(_lead, out)
        whole = re.compile(rf"(?:^|\n)\s*{escaped}\b[^.!?\n]*[.!]?\s*", re.I)
        out = whole.sub(lambda m: "" if m.start() == 0 else "\n", out)
    return tidy_spacing(out)


def strip_closing_recap(text: str) -> str:
    folded = fold_apostrophes(text)
    sentences = split_sentences(folded)
    if len(sentences) < 2:
        return text.strip()
    openers = [fold_apostrophes(o).lower() for o in CLOSING_RECAP_OPENERS]
    kept = [s for s in sentences if not any(s.strip().lower().startswith(o) for o in openers)]
    if not kept:
        return text.strip()
    return tidy_spacing(" ".join(kept))


def scrub_split_negation(text: str) -> str:
    folded = fold_apostrophes(text)
    pattern = re.compile(
        r"\b((?:It|This|That|We|They|He|She|You))('s|'re)?\s+(?:is|are|was|were)?\s*n(?:ot|'t)\s+"
        r"[^.!?]{2,80}[.!?]\s+(\1(?:'s|'re|\s+is|\s+are)\s+[^.!?\n]+[.!]?)",
        re.I,
    )
    return tidy_spacing(pattern.sub(lambda m: m.group(3).strip(), folded))


def scrub_slop(
    text: str,
    *,
    avoid_words: list[str] | None = None,
    hashtags: bool | None = None,
) -> str:
    out = strip_wrappers(text)
    out = strip_faux_insight_openers(out)
    out = strip_closing_recap(out)
    out = strip_phrases(out, list(SLOP_WORDS))
    out = strip_phrases(out, list(BANNED_PHRASES))
    if avoid_words:
        out = strip_phrases(out, list(avoid_words))
    if hashtags is False:
        out = strip_hashtags(out)
    out = scrub_split_negation(out)
    return tidy_spacing(out)
