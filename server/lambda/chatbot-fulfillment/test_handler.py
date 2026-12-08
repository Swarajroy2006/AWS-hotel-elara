"""Unit tests for the Lex Lambda date and room-search follow-up flow."""

from __future__ import annotations

import datetime as dt
import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch


class _UnusedTable:
    def query(self, **_params):
        raise AssertionError("DynamoDB should not be queried by these pure handler tests")


class _UnusedCondition:
    def eq(self, _value):
        return self

    def between(self, _start, _end):
        return self

    def __and__(self, _other):
        return self


def _load_handler_module():
    boto3_stub = types.ModuleType("boto3")
    boto3_stub.resource = lambda *_args, **_kwargs: types.SimpleNamespace(
        Table=lambda _name: _UnusedTable()
    )
    dynamodb_stub = types.ModuleType("boto3.dynamodb")
    conditions_stub = types.ModuleType("boto3.dynamodb.conditions")
    conditions_stub.Attr = lambda *_args, **_kwargs: _UnusedCondition()
    conditions_stub.Key = lambda *_args, **_kwargs: _UnusedCondition()
    boto3_stub.dynamodb = dynamodb_stub
    dynamodb_stub.conditions = conditions_stub
    sys.modules.setdefault("boto3", boto3_stub)
    sys.modules.setdefault("boto3.dynamodb", dynamodb_stub)
    sys.modules.setdefault("boto3.dynamodb.conditions", conditions_stub)

    source = Path(__file__).with_name("index.py")
    spec = importlib.util.spec_from_file_location("elaryn_lambda_handler", source)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


HANDLER = _load_handler_module()


class HotelDateParsingTests(unittest.TestCase):
    def test_indian_slash_date_is_day_first(self):
        self.assertEqual(
            HANDLER._parse_hotel_date("09/12/2026", dt.date(2026, 12, 8)),
            "2026-12-09",
        )

    def test_indian_dash_date_is_day_first(self):
        self.assertEqual(
            HANDLER._parse_hotel_date("09-12-2026", dt.date(2026, 12, 8)),
            "2026-12-09",
        )

    def test_iso_date_is_preserved(self):
        self.assertEqual(
            HANDLER._parse_hotel_date("2026-12-09", dt.date(2026, 12, 8)),
            "2026-12-09",
        )

    def test_relative_dates_use_hotel_local_day(self):
        today = dt.date(2026, 12, 8)
        self.assertEqual(HANDLER._parse_hotel_date("today", today), "2026-12-08")
        self.assertEqual(HANDLER._parse_hotel_date("tomorrow", today), "2026-12-09")
        self.assertEqual(
            HANDLER._parse_hotel_date("day after tomorrow", today),
            "2026-12-10",
        )

    def test_original_date_value_overrides_lex_us_interpretation(self):
        slots = {
            "CheckInDate": {
                "value": {
                    "originalValue": "09/12/2026",
                    "interpretedValue": "2026-09-12",
                }
            }
        }
        self.assertEqual(HANDLER._date_slot_value(slots, "CheckInDate"), "2026-12-09")


class AvailabilityFollowupTests(unittest.TestCase):
    def setUp(self):
        self.today = dt.date(2026, 12, 8)
        self.today_patch = patch.object(HANDLER, "_hotel_today", return_value=self.today)
        self.today_patch.start()
        self.addCleanup(self.today_patch.stop)

    def test_date_followup_after_room_list_collects_checkout_then_guests(self):
        attributes = {"elarynPendingAvailability": "true"}

        first, complete = HANDLER._availability_followup(
            {"inputTranscript": "09/12/2026"}, attributes
        )
        self.assertFalse(complete)
        self.assertIn("check-out", first["message"].casefold())
        self.assertEqual(attributes["elarynPendingCheckIn"], "2026-12-09")

        second, complete = HANDLER._availability_followup(
            {"inputTranscript": "10/12/2026"}, attributes
        )
        self.assertFalse(complete)
        self.assertIn("guests", second["message"].casefold())
        self.assertEqual(attributes["elarynPendingCheckOut"], "2026-12-10")

        with patch.object(
            HANDLER,
            "_find_rooms",
            return_value={
                "rooms": [{"roomId": "room-101"}],
                "message": "I found one matching room.",
            },
        ) as find_rooms:
            final, complete = HANDLER._availability_followup(
                {"inputTranscript": "2"}, attributes
            )

        self.assertTrue(complete)
        self.assertEqual(final["intent"], "RoomAvailabilityIntent")
        self.assertEqual(final["rooms"][0]["roomId"], "room-101")
        self.assertIn("website", final["message"].casefold())
        self.assertEqual(find_rooms.call_args.args[1], "RoomAvailabilityIntent")
        self.assertNotIn("elarynPendingAvailability", attributes)
        self.assertNotIn("elarynPendingCheckIn", attributes)
        self.assertNotIn("elarynPendingCheckOut", attributes)

    def test_today_is_rejected_as_a_same_day_checkin(self):
        attributes = {"elarynPendingAvailability": "true"}
        result, complete = HANDLER._availability_followup(
            {"inputTranscript": "today"}, attributes
        )
        self.assertFalse(complete)
        self.assertIn("must be a future date", result["message"].casefold())
        self.assertNotIn("elarynPendingCheckIn", attributes)

    def test_checkout_must_be_later_than_checkin(self):
        attributes = {
            "elarynPendingAvailability": "true",
            "elarynPendingCheckIn": "2026-12-09",
        }
        result, complete = HANDLER._availability_followup(
            {"inputTranscript": "09/12/2026"}, attributes
        )
        self.assertFalse(complete)
        self.assertIn("must be after check-in", result["message"].casefold())
        self.assertNotIn("elarynPendingCheckOut", attributes)


if __name__ == "__main__":
    unittest.main()
