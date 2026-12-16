"""
Independent slop scorer — does not import the Next.js app and does not call an LLM.

Mirrors apps/web/lib/slop-score.ts detectors closely enough that the shared
fixtures in fixtures.json pass in both languages. Drift between this file and
the TypeScript scorer is caught by pytest + vitest on the same corpus.
"""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
LEXICON = json.loads((HERE / "lexicon.json").read_text(encoding="utf-8"))
FIXTURES = json.loads((HERE / "fixtures.json").read_text(encoding="utf-8"))

SLOP_WORDS = LEXICON["slopWords"]
BANNED_PHRASES = LEXICON["bannedPhrases"]
FAUX_INSIGHT = LEXICON["fauxInsightOpeners"]
CLOSING_RECAP_OPENERS = LEXICON["closingRecapOpeners"]
# Score-only: scrub.py never deletes these, a rewrite is the only safe fix.
RED_FLAG_WORDS = LEXICON["redFlagWords"]
RED_FLAG_PHRASES = LEXICON["redFlagPhrases"]

WEIGHTS = {
    "banned-word": 3,
    "banned-phrase": 3,
    "negation-assertion": 4,
    "faux-insight": 3,
    "rhetorical-opener": 3,
    "weasel-attribution": 3,
    "importance-puffery": 3,
    "negation-correction": 4,
    "negation-comma-contrast": 4,
    "connector-dash": 2,
    "tricolon": 4,
    "anaphoric-triple": 4,
    "question-fragment": 3,
    "false-dichotomy": 3,
    "closing-recap": 3,
    "engagement-bait": 4,
    "uniform-rhythm": 4,
}

SLOP_SCORE_LIMIT = 3

WEASEL = [
    "experts agree",
    "studies show",
    "research shows",
    "many believe",
    "it is widely known",
    "it's widely known",
    "sources say",
]
PUFFERY = [
    "pivotal moment",
    "plays a vital role",
    "plays a crucial role",
    "cannot be overstated",
    "can't be overstated",
    "marks a turning point",
    "serves as a hub",
    "a stark reminder",
]

APOSTROPHE = re.compile(r"[\u2018\u2019\u02BC]")

NEGATION_CLASSIC = re.compile(
    r"\b(?:is|are|was|were|'s|'re)\s*n[o']t\s+(?:just\s+)?[^.!?;]{2,70}[,\u2013\u2014:]\s*"
    r"(?:it|this|that|these|those|they|he|she|we|you)(?:'s|'re|\s+is|\s+are|\s+was|\s+were)\b",
    re.I,
)
NEGATION_SPLIT = re.compile(
    r"\b((?:It|This|That|We|They|He|She|You))('s|'re)?\s+(?:is|are|was|were)?\s*n(?:ot|'t)\s+"
    r"[^.!?]{2,80}[.!?]\s+\1(?:'s|'re|\s+is|\s+are)\b",
    re.I,
)
NEGATION_MODAL = re.compile(
    r"\b(?:won'?t|will not|can'?t|cannot|doesn'?t|don'?t)\s+[^.!?;]{2,70}[.!?;,]\s*"
    r"(?:it|this|that|these|those|they|he|she|we|you)(?:'ll|'d|\s+will|\s+would|\s+can)\b",
    re.I,
)
NEGATION_CORRECTION = re.compile(r"\bnot\s+[^.!?;]{2,60},\s*but\s+[^.!?;]{2,60}", re.I)
NEGATION_COMMA = re.compile(r"(?:,|:)\s+not\s+[a-z][^.!?;]{2,60}", re.I)
CONNECTOR_DASH = re.compile(r"[–—]")
ANAPHORIC_TRIPLE = re.compile(
    r"\b(\w+)\s+[^,.!?;]{1,40},\s*\1\s+[^,.!?;]{1,40},\s*\1\s+", re.I
)
QUESTION_FRAGMENT = re.compile(r"\?\s+([A-Z][a-z]*(?:\s+[a-z]+)?)\.(?:\s|$)")
FALSE_DICHOTOMY = re.compile(
    r"\bno\s+(?:in[- ]between|middle ground|halfway|half measures)\b", re.I
)
TRICOLON = re.compile(
    r"(?:^|[.!?\n]\s)((?:[A-Z][a-z]+(?:\s[a-z]+){0,2}\.\s){2}[A-Z][a-z]+(?:\s[a-z]+){0,2}\.)"
)
RHETORICAL = re.compile(
    r"(?:^|\n)\s*(?:what if i told you|ever wonder(?:ed)?|have you ever|sound familiar|"
    r"why does this matter|what does this mean)\b[^\n]*",
    re.I,
)
DISMISSIVE = re.compile(
    r"(?:^|\n)\s*another\s+[^.!?\n]{2,60}\?\s*(?:yawn|meh|shrug|sure|great|cool|groundbreaking)\b",
    re.I,
)
CLOSING_RECAP = re.compile(
    r"(?:^|\n)\s*(?:in short|to sum up|to summarise|to summarize|the bottom line|tl;?dr|in summary)\b[^\n]*",
    re.I,
)
ENGAGEMENT_OPENERS = re.compile(
    r"^(?:what|how|who|which|where|when)(?:'s|\s+do|\s+would|\s+d'you|\s+would you|"
    r"\s+do you|\s+are you|\s+did you|'d you)\b|^(?:thoughts|agree|am i wrong|change my mind)\b",
    re.I,
)


def fold_apostrophes(text: str) -> str:
    return APOSTROPHE.sub("'", text)


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text)
    return [p.strip() for p in parts if p.strip()]


def word_count(text: str) -> int:
    return len([w for w in text.split() if w])


@dataclass
class Hit:
    category: str
    evidence: str
    weight: int


@dataclass
class SlopResult:
    score: int
    density: float
    hits: list[Hit] = field(default_factory=list)
    word_count: int = 0


def _literal_hits(text: str, phrase: str) -> list[str]:
    escaped = re.escape(phrase)
    return re.findall(rf"\b{escaped}\b", text, flags=re.I)


def score_slop(text: str, avoid_words: list[str] | None = None) -> SlopResult:
    folded = fold_apostrophes(text)
    hits: list[Hit] = []

    for phrase in SLOP_WORDS:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("banned-word", m.strip()[:80], WEIGHTS["banned-word"]))
    for phrase in BANNED_PHRASES:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("banned-phrase", m.strip()[:80], WEIGHTS["banned-phrase"]))
    for phrase in FAUX_INSIGHT:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("faux-insight", m.strip()[:80], WEIGHTS["faux-insight"]))
    for phrase in WEASEL:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("weasel-attribution", m.strip()[:80], WEIGHTS["weasel-attribution"]))
    for phrase in PUFFERY:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("importance-puffery", m.strip()[:80], WEIGHTS["importance-puffery"]))
    for phrase in RED_FLAG_WORDS:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("banned-word", m.strip()[:80], WEIGHTS["banned-word"]))
    for phrase in RED_FLAG_PHRASES:
        for m in _literal_hits(folded, phrase):
            hits.append(Hit("banned-phrase", m.strip()[:80], WEIGHTS["banned-phrase"]))
    if avoid_words:
        for phrase in avoid_words:
            phrase = phrase.strip()
            if not phrase:
                continue
            for m in _literal_hits(folded, phrase):
                hits.append(Hit("banned-word", m.strip()[:80], WEIGHTS["banned-word"]))

    seen: set[int] = set()
    for pattern, cat in (
        (NEGATION_CLASSIC, "negation-assertion"),
        (NEGATION_SPLIT, "negation-assertion"),
        (NEGATION_MODAL, "negation-assertion"),
        (NEGATION_CORRECTION, "negation-correction"),
        (NEGATION_COMMA, "negation-comma-contrast"),
        (RHETORICAL, "rhetorical-opener"),
        (DISMISSIVE, "rhetorical-opener"),
        (CONNECTOR_DASH, "connector-dash"),
        (TRICOLON, "tricolon"),
        (ANAPHORIC_TRIPLE, "anaphoric-triple"),
        (QUESTION_FRAGMENT, "question-fragment"),
        (FALSE_DICHOTOMY, "false-dichotomy"),
        (CLOSING_RECAP, "closing-recap"),
    ):
        for m in pattern.finditer(folded):
            if cat == "negation-assertion" and m.start() in seen:
                continue
            if cat == "negation-assertion":
                seen.add(m.start())
            if cat == "connector-dash":
                before = folded[m.start() - 1] if m.start() > 0 else ""
                after = folded[m.end()] if m.end() < len(folded) else ""
                if before.isdigit() and after.isdigit():
                    continue
            hits.append(Hit(cat, m.group(0).strip()[:80], WEIGHTS[cat]))

    sentences = split_sentences(folded)
    if len(sentences) >= 2 and sentences[-1].endswith("?"):
        last = sentences[-1]
        weight = WEIGHTS["engagement-bait"] if ENGAGEMENT_OPENERS.search(last) else 3
        hits.append(Hit("engagement-bait", last[:80], weight))

    if len(sentences) >= 4:
        lengths = [word_count(s) for s in sentences]
        mean = sum(lengths) / len(lengths)
        if mean > 0:
            variance = sum((n - mean) ** 2 for n in lengths) / len(lengths)
            cv = math.sqrt(variance) / mean
            if cv < 0.3:
                hits.append(
                    Hit(
                        "uniform-rhythm",
                        f"{len(sentences)} sentences averaging {mean:.1f} words, variation {cv:.2f}",
                        WEIGHTS["uniform-rhythm"],
                    )
                )

    score = sum(h.weight for h in hits)
    wc = word_count(text)
    return SlopResult(
        score=score,
        density=(score / wc) * 100 if wc else 0.0,
        hits=hits,
        word_count=wc,
    )


def needs_repair(result: SlopResult) -> bool:
    return result.score >= SLOP_SCORE_LIMIT
