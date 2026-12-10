"""Unit tests for the Lex Lambda date and room-search follow-up flow."""

from __future__ import annotations

import datetime as dt
import importlib.util
import json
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

    def test_booking_prompts_use_the_day_first_display_format(self):
        self.assertEqual(
            HANDLER._slot_prompt("CheckInDate"),
            "What date would you like to check in? (DD/MM/YYYY)",
        )
        self.assertEqual(
            HANDLER._slot_prompt("CheckOutDate"),
            "What date would you like to check out? (DD/MM/YYYY)",
        )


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
        self.assertEqual(first["message"], "Your check-in date is 09/12/2026. What is your check-out date?")
        self.assertEqual(first["dateSlot"], "CheckOutDate")
        self.assertEqual(attributes["elarynPendingCheckIn"], "2026-12-09")

        second, complete = HANDLER._availability_followup(
            {"inputTranscript": "10/12/2026"}, attributes
        )
        self.assertFalse(complete)
        self.assertIn("guests", second["message"].casefold())
        self.assertNotIn("dateSlot", second)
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
        self.assertIn("09/12/2026", result["message"])
        self.assertEqual(result["dateSlot"], "CheckOutDate")
        self.assertEqual(attributes["elarynPendingCheckIn"], "2026-12-09")
        self.assertNotIn("elarynPendingCheckOut", attributes)



def _slot(value: str) -> dict[str, Any]:
    return {
        "shape": "Scalar",
        "value": {
            "originalValue": value,
            "interpretedValue": value,
            "resolvedValues": [value],
        },
    }


class ChatbotDatePresentationTests(unittest.TestCase):
    def test_room_availability_messages_format_dates_and_keep_iso_payload_values(self):
        room = {
            "roomId": "room-1",
            "name": "Garden suite",
            "category": "Suite",
            "maxOccupancy": 2,
            "pricePerNight": 10000,
        }
        with (
            patch.object(HANDLER, "_active_rooms", return_value=[room]),
            patch.object(HANDLER, "_room_available_for_nights", return_value=True),
            patch.object(HANDLER, "_hotel_today", return_value=dt.date(2026, 12, 8)),
        ):
            result = HANDLER._find_rooms(
                {
                    "CheckInDate": _slot("09/12/2026"),
                    "CheckOutDate": _slot("10/12/2026"),
                },
                "RoomAvailabilityIntent",
            )

        self.assertIn("from 09/12/2026 to 10/12/2026", result["message"])
        self.assertEqual(result["checkIn"], "2026-12-09")
        self.assertEqual(result["checkOut"], "2026-12-10")


class Issue36DialogValidationTests(unittest.TestCase):
    def setUp(self):
        self.today = dt.date(2026, 12, 8)
        self.today_patch = patch.object(HANDLER, "_hotel_today", return_value=self.today)
        self.today_patch.start()
        self.addCleanup(self.today_patch.stop)

    def _dialog_event(self, intent_name, slots, attributes=None):
        return {
            "invocationSource": "DialogCodeHook",
            "sessionState": {
                "intent": {
                    "name": intent_name,
                    "state": "InProgress",
                    "slots": slots,
                },
                "sessionAttributes": attributes or {},
            },
            "requestAttributes": {"elaraTurnId": "issue36-turn-001"},
            "inputTranscript": "",
        }

    def test_checkin_past_is_rejected_immediately_and_reelicited(self):
        response = HANDLER.handler(
            self._dialog_event(
                "RoomAvailabilityIntent",
                {"CheckInDate": _slot("2026-12-08"), "CheckOutDate": None, "NumberOfGuests": None},
            ),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"], {
            "type": "ElicitSlot",
            "slotToElicit": "CheckInDate",
        })
        self.assertEqual(response["messages"][0]["content"], "Check-in must be a future date.")
        self.assertIsNone(response["sessionState"]["intent"]["slots"]["CheckInDate"])

    def test_checkout_equal_to_checkin_is_rejected_immediately(self):
        response = HANDLER.handler(
            self._dialog_event(
                "RoomAvailabilityIntent",
                {
                    "CheckInDate": _slot("2026-12-09"),
                    "CheckOutDate": _slot("2026-12-09"),
                    "NumberOfGuests": None,
                },
            ),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "CheckOutDate")
        self.assertEqual(response["messages"][0]["content"], "Check-out must be later than check-in.")
        self.assertIsNone(response["sessionState"]["intent"]["slots"]["CheckOutDate"])

    def test_checkout_before_checkin_is_rejected_immediately(self):
        response = HANDLER.handler(
            self._dialog_event(
                "ReservationIntent",
                {
                    "CheckInDate": _slot("2026-12-10"),
                    "CheckOutDate": _slot("2026-12-09"),
                    "NumberOfGuests": None,
                    "RoomCategory": None,
                },
            ),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "CheckOutDate")
        self.assertEqual(response["messages"][0]["content"], "Check-out must be later than check-in.")

    def test_stay_over_31_nights_is_rejected_immediately(self):
        response = HANDLER.handler(
            self._dialog_event(
                "RoomAvailabilityIntent",
                {
                    "CheckInDate": _slot("2026-12-09"),
                    "CheckOutDate": _slot("2027-01-10"),
                    "NumberOfGuests": None,
                },
            ),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "CheckOutDate")
        self.assertEqual(response["messages"][0]["content"], "Maximum stay duration is 31 nights.")

    def test_guest_count_above_12_is_rejected_immediately(self):
        response = HANDLER.handler(
            self._dialog_event(
                "RoomAvailabilityIntent",
                {
                    "CheckInDate": _slot("2026-12-09"),
                    "CheckOutDate": _slot("2026-12-10"),
                    "NumberOfGuests": _slot("13"),
                },
            ),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "NumberOfGuests")
        self.assertEqual(response["messages"][0]["content"], "Please enter a guest count between 1 and 12.")

    def test_exactly_31_nights_remains_allowed(self):
        nights = HANDLER._get_nights("2026-12-09", "2027-01-09")
        self.assertEqual(len(nights), 31)

    def test_32_nights_is_rejected_by_final_fulfillment_validation(self):
        with self.assertRaisesRegex(ValueError, "Maximum stay duration is 31 nights"):
            HANDLER._get_nights("2026-12-09", "2027-01-10")

    def test_fallback_intent_prompts_again_instead_of_ending_silently(self):
        response = HANDLER.handler(
            self._dialog_event("FallbackIntent", {}),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["type"], "ElicitIntent")
        self.assertIn("I didn't understand that request.", response["messages"][0]["content"])
        self.assertIn("elarynResponse", response["sessionState"]["sessionAttributes"])

    def test_pending_availability_fallback_returns_checkin_date_picker_metadata(self):
        response = HANDLER.handler(
            self._dialog_event(
                "FallbackIntent",
                {},
                {"elarynPendingAvailability": "true"},
            ),
            None,
        )
        payload = json.loads(response["sessionState"]["sessionAttributes"]["elarynResponse"])
        self.assertEqual(payload["dateSlot"], "CheckInDate")

    def test_fallback_inside_guest_elicitation_reprompts_the_same_slot(self):
        saved_slots = {
            "CheckInDate": _slot("2026-12-09"),
            "CheckOutDate": _slot("2026-12-10"),
            "NumberOfGuests": None,
        }
        attributes = {
            "elarynActiveIntent": "RoomAvailabilityIntent",
            "elarynActiveSlots": json.dumps(saved_slots),
            "elarynActiveSlot": "NumberOfGuests",
        }
        event = self._dialog_event("FallbackIntent", {}, attributes)
        event["inputTranscript"] = "13"
        response = HANDLER.handler(event, None)
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "NumberOfGuests")
        self.assertEqual(response["messages"][0]["content"], "Please enter a guest count between 1 and 12.")

    def test_fallback_can_recover_a_valid_day_first_date(self):
        saved_slots = {
            "CheckInDate": None,
            "CheckOutDate": None,
            "NumberOfGuests": None,
        }
        attributes = {
            "elarynActiveIntent": "RoomAvailabilityIntent",
            "elarynActiveSlots": json.dumps(saved_slots),
            "elarynActiveSlot": "CheckInDate",
        }
        event = self._dialog_event("FallbackIntent", {}, attributes)
        event["inputTranscript"] = "09/12/2026"
        response = HANDLER.handler(event, None)
        self.assertEqual(response["sessionState"]["dialogAction"]["slotToElicit"], "CheckOutDate")
        restored = json.loads(response["sessionState"]["sessionAttributes"]["elarynActiveSlots"])
        self.assertEqual(
            restored["CheckInDate"]["value"]["interpretedValue"],
            "2026-12-09",
        )

    def test_changing_to_another_intent_clears_abandoned_booking_state(self):
        attributes = {
            "elarynActiveIntent": "RoomAvailabilityIntent",
            "elarynActiveSlots": json.dumps({"CheckInDate": _slot("2026-12-09")}),
            "elarynActiveSlot": "CheckOutDate",
            "elarynPendingAvailability": "true",
            "elarynPendingCheckIn": "2026-12-09",
        }
        response = HANDLER.handler(
            self._dialog_event("HotelInformationIntent", {}, attributes),
            None,
        )
        self.assertEqual(response["sessionState"]["dialogAction"]["type"], "Delegate")
        updated = response["sessionState"]["sessionAttributes"]
        self.assertNotIn("elarynActiveIntent", updated)
        self.assertNotIn("elarynActiveSlots", updated)
        self.assertNotIn("elarynActiveSlot", updated)
        self.assertNotIn("elarynPendingAvailability", updated)
        self.assertNotIn("elarynPendingCheckIn", updated)



if __name__ == "__main__":
    unittest.main()
