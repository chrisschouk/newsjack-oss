"""Production Jack probe boundaries."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import check_shipped


class FakeResponse:
    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def read(self) -> bytes:
        return b"[]"


class CheckShippedTest(unittest.TestCase):
    def test_fetch_recent_excludes_rows_without_enforcement_metadata(self) -> None:
        requested: list[str] = []

        def fake_urlopen(request: object, timeout: int) -> FakeResponse:
            requested.append(request.full_url)  # type: ignore[attr-defined]
            self.assertEqual(timeout, 30)
            return FakeResponse()

        with (
            patch.object(check_shipped, "SUPABASE_URL", "https://newsjack.example"),
            patch.object(check_shipped, "SERVICE_KEY", "test-service-key"),
            patch.object(check_shipped.urllib.request, "urlopen", fake_urlopen),
        ):
            self.assertEqual(check_shipped.fetch_recent(), [])

        self.assertEqual(len(requested), 1)
        self.assertIn("generation_settings=not.is.null", requested[0])


if __name__ == "__main__":
    unittest.main()
