"""Shared fixture corpus + scrub smoke tests for the independent Python slop tools."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from score import FIXTURES, SLOP_SCORE_LIMIT, needs_repair, score_slop
from scrub import scrub_slop

HERE = Path(__file__).resolve().parent
LEXICON = json.loads((HERE / "lexicon.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", FIXTURES["clean"], ids=lambda c: c["id"])
def test_clean_scores_zero(case: dict) -> None:
    result = score_slop(case["post"])
    assert result.score == 0, f"{case['id']}: {[(h.category, h.evidence) for h in result.hits]}"


@pytest.mark.parametrize("case", FIXTURES["sloppy"], ids=lambda c: c["id"])
def test_sloppy_trips_expected_category(case: dict) -> None:
    result = score_slop(case["post"])
    assert result.score >= SLOP_SCORE_LIMIT
    categories = {h.category for h in result.hits}
    assert case["expectCategory"] in categories, categories


def test_astra_scrub_without_llm() -> None:
    case = next(c for c in FIXTURES["sloppy"] if c["id"] == "real-astra-split-negation")
    assert needs_repair(score_slop(case["post"]))
    cleaned = scrub_slop(case["post"])
    assert "We're not chatting" not in cleaned
    assert "We're hiring one" in cleaned
    assert not needs_repair(score_slop(cleaned))


def test_hashtags_and_banned_words_scrub() -> None:
    text = "We should delve into sync #MusicIndustry today."
    cleaned = scrub_slop(text, hashtags=False)
    assert "#" not in cleaned
    assert "delve" not in cleaned.lower()
    assert scrub_slop(cleaned, hashtags=False) == cleaned  # idempotent


def test_avoid_words() -> None:
    cleaned = scrub_slop("This is genuinely curious work.", avoid_words=["genuinely", "curious"])
    assert "genuinely" not in cleaned.lower()
    assert "curious" not in cleaned.lower()


def test_lexicon_has_expected_keys() -> None:
    assert "delve" in LEXICON["slopWords"]
    assert "here's the truth" in LEXICON["fauxInsightOpeners"]
