"""Amazon Lex V2 fulfillment for Hotel Elara's Elaryn 2.0 bot.

This handler is intentionally read-only. It queries the existing Hotel Elara
DynamoDB table for active room records, date-night reservations, and published
facility content. Booking mutations and payment actions remain on the website.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
import json
import os
import re
import traceback
from typing import Any
from zoneinfo import ZoneInfo

import boto3
from boto3.dynamodb.conditions import Attr, Key

DYNAMODB_REGION = os.environ.get("DYNAMODB_REGION", "ap-south-1")
DYNAMODB_TABLE_NAME = os.environ.get("DYNAMODB_TABLE_NAME", "hotel-elara-main")
ROOMS_INDEX_NAME = os.environ.get("ROOMS_INDEX_NAME", "GSI1")
CONTENT_INDEX_NAME = os.environ.get("CONTENT_INDEX_NAME", "GSI1")

HOTEL = {
    "name": "Hotel Elara",
    "address": "EM-4/1, Sector-V, Salt Lake, Kolkata-700091, West Bengal, India",
    "phone": "+91 8697459659",
    "email": "info@hotelelara.xyz",
    "check_in": "3:00 PM",
    "check_out": "12:00 PM",
    "front_desk": "24 Hours Daily",
}

RATE_NOTICE = (
    " Rates shown are indicative values from the configured demo room inventory, "
    "not a confirmed booking quote. The website recalculates the full price and "
    "availability before a reservation is placed."
)

def _json_default(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")


_dynamodb = boto3.resource("dynamodb", region_name=DYNAMODB_REGION)
_table = _dynamodb.Table(DYNAMODB_TABLE_NAME)


HOTEL_TIME_ZONE = ZoneInfo("Asia/Kolkata")


def _hotel_today() -> dt.date:
    return dt.datetime.now(HOTEL_TIME_ZONE).date()


def _format_hotel_date(iso_date: str) -> str:
    return dt.date.fromisoformat(iso_date).strftime("%d/%m/%Y")


def _parse_hotel_date(raw_value: Any, today: dt.date | None = None) -> str | None:
    """Normalize explicit Indian dates and relative dates to Hotel Elara local ISO dates."""
    if not isinstance(raw_value, str):
        return None

    raw = raw_value.strip()
    if not raw:
        return None

    current_day = today or _hotel_today()
    normalized = raw.casefold()
    relative_dates = {
        "today": current_day,
        "tomorrow": current_day + dt.timedelta(days=1),
        "day after tomorrow": current_day + dt.timedelta(days=2),
        "the day after tomorrow": current_day + dt.timedelta(days=2),
    }
    if normalized in relative_dates:
        return relative_dates[normalized].isoformat()

    # Hotel Elara is in India: slash/dash dates are day-first, not US month-first.
    day_first = re.fullmatch(r"(\d{1,2})[/-](\d{1,2})[/-](\d{4})", raw)
    if day_first:
        day, month, year = (int(part) for part in day_first.groups())
        try:
            return dt.date(year, month, day).isoformat()
        except ValueError:
            return None

    try:
        return dt.date.fromisoformat(raw).isoformat()
    except ValueError:
        return None


def _slot_value(slots: dict[str, Any], name: str) -> str | None:
    slot = slots.get(name) or {}
    value = slot.get("value") or {}
    return (
        value.get("interpretedValue")
        or value.get("originalValue")
        or next(iter(value.get("resolvedValues") or []), None)
    )


def _date_slot_value(slots: dict[str, Any], name: str) -> str | None:
    slot = slots.get(name) or {}
    value = slot.get("value") or {}
    original = value.get("originalValue")
    normalized = _parse_hotel_date(original)
    if normalized:
        return normalized
    return (
        value.get("interpretedValue")
        or next(iter(value.get("resolvedValues") or []), None)
        or original
    )


def _format_inr(value: Any) -> str:
    try:
        amount = int(round(float(value)))
    except (TypeError, ValueError, OverflowError):
        return "Price available on request"
    digits = str(abs(amount))
    if len(digits) > 3:
        last = digits[-3:]
        remaining = digits[:-3]
        groups = []
        while remaining:
            groups.insert(0, remaining[-2:])
            remaining = remaining[:-2]
        digits = ",".join(groups + [last])
    return f"{'-' if amount < 0 else ''}₹{digits}"


def _query_all(**params: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    response = _table.query(**params)
    items.extend(response.get("Items", []))
    while response.get("LastEvaluatedKey"):
        response = _table.query(
            **params,
            ExclusiveStartKey=response["LastEvaluatedKey"],
        )
        items.extend(response.get("Items", []))
    return items


def _get_nights(check_in: str, check_out: str) -> list[str]:
    try:
        start = dt.date.fromisoformat(check_in)
        end = dt.date.fromisoformat(check_out)
    except (TypeError, ValueError):
        raise ValueError("Check-in and check-out must be valid calendar dates.")

    if start.isoformat() != check_in or end.isoformat() != check_out:
        raise ValueError("Check-in and check-out must be valid calendar dates.")

    today = _hotel_today()
    if start <= today:
        raise ValueError("Check-in must be a future date.")
    if end <= start:
        raise ValueError("Check-out must be later than check-in.")

    count = (end - start).days
    if count > 31:
        raise ValueError("Maximum stay duration is 31 nights.")
    return [(start + dt.timedelta(days=index)).isoformat() for index in range(count)]


def _room_matches(room: dict[str, Any], category: str | None, bed_type: str | None) -> bool:
    room_category = str(room.get("category") or "").casefold()
    room_bed = str(room.get("bedType") or "").casefold()
    room_name = str(room.get("name") or "").casefold()

    if category:
        wanted = category.casefold().strip()
        if wanted not in room_category and wanted not in room_bed and wanted not in room_name:
            return False
    if bed_type:
        wanted = bed_type.casefold().strip()
        if wanted not in room_bed and room_bed not in wanted:
            return False
    return True


def _active_rooms(slots: dict[str, Any]) -> list[dict[str, Any]]:
    guests_raw = _slot_value(slots, "NumberOfGuests")
    budget_raw = _slot_value(slots, "MaxBudget")
    category = _slot_value(slots, "RoomCategory")
    bed_type = _slot_value(slots, "BedType")

    guests = None
    if guests_raw:
        try:
            guests = int(guests_raw)
        except (TypeError, ValueError):
            raise ValueError("Please enter a guest count between 1 and 12.")
        if guests < 1 or guests > 12:
            raise ValueError("Please enter a guest count between 1 and 12.")

    max_budget = None
    if budget_raw:
        try:
            max_budget = float(budget_raw)
        except (TypeError, ValueError):
            raise ValueError("Please enter a valid nightly budget.")
        if max_budget <= 0 or max_budget > 200000:
            raise ValueError("Please enter a nightly budget greater than ₹0 and no more than ₹2,00,000.")

    rooms = _query_all(
        IndexName=ROOMS_INDEX_NAME,
        KeyConditionExpression=Key("GSI1PK").eq("ROOMS"),
        FilterExpression=Attr("status").eq("ACTIVE"),
    )

    candidates = []
    for room in rooms:
        # The hotel API rejects rooms without an explicit INR price.
        if room.get("currency") != "INR":
            continue
        if not _room_matches(room, category, bed_type):
            continue
        if guests is not None and int(room.get("maxOccupancy") or 0) < guests:
            continue
        if max_budget is not None and float(room.get("pricePerNight") or 0) > max_budget:
            continue
        candidates.append(room)

    candidates.sort(key=lambda item: float(item.get("pricePerNight") or 0))
    return candidates


def _room_available_for_nights(room: dict[str, Any], nights: list[str]) -> bool:
    if not nights:
        return True

    room_id = str(room.get("roomId") or str(room.get("PK", "")).removeprefix("ROOM#"))
    if not room_id:
        return False

    # Strongly consistent base-table query. ACTIVE reservations and unexpired
    # HELD reservations block the room; expired holds do not.
    reservations = _query_all(
        KeyConditionExpression=(
            Key("PK").eq(f"ROOM#{room_id}")
            & Key("SK").between(f"NIGHT#{nights[0]}", f"NIGHT#{nights[-1]}")
        ),
        ConsistentRead=True,
    )
    now_epoch = int(dt.datetime.now(dt.timezone.utc).timestamp())
    for reservation in reservations:
        status = reservation.get("status")
        if status == "ACTIVE":
            return False
        if status == "HELD" and int(reservation.get("holdExpiresAtEpoch") or 0) > now_epoch:
            return False
    return True


def _room_card(room: dict[str, Any]) -> dict[str, Any]:
    room_id = str(room.get("roomId") or str(room.get("PK", "")).removeprefix("ROOM#"))
    nightly_rate = room.get("pricePerNight")
    return {
        "roomId": room_id,
        "name": room.get("name") or "Hotel Elara room",
        "category": room.get("category") or "",
        "bedType": room.get("bedType") or "",
        "pricePerNight": nightly_rate,
        "currency": "INR",
        "maxOccupancy": int(room.get("maxOccupancy") or 1),
        "priceLabel": f"{_format_inr(nightly_rate)} per night",
    }


def _find_rooms(slots: dict[str, Any], intent_name: str) -> dict[str, Any]:
    check_in = _date_slot_value(slots, "CheckInDate")
    check_out = _date_slot_value(slots, "CheckOutDate")

    if bool(check_in) != bool(check_out):
        return {
            "message": "Please provide both your check-in and check-out dates so I can check availability."
        }

    if intent_name == "RoomAvailabilityIntent" and not check_in:
        return {"message": "Please tell me your check-in and check-out dates to check availability."}

    nights: list[str] = []
    if check_in and check_out:
        nights = _get_nights(check_in, check_out)

    rooms = _active_rooms(slots)
    matching = [room for room in rooms if _room_available_for_nights(room, nights)]
    cards = [_room_card(room) for room in matching[:5]]

    if not cards:
        if nights:
            return {
                "rooms": [],
                "message": (
                    "I could not find an active room without a conflicting reservation or "
                    "unexpired hold for those dates. Try different dates or room preferences."
                ),
            }
        return {
            "rooms": [],
            "message": (
                "I could not find an active room matching those preferences. Try another "
                "category, bed type, guest count, or nightly budget."
            ),
        }

    if intent_name == "RoomPriceIntent":
        message = "Here are the configured indicative nightly rates for matching rooms." + RATE_NOTICE
    elif nights:
        message = (
            f"I found {len(cards)} room option(s) without an active reservation or "
            f"unexpired hold from {_format_hotel_date(check_in)} to {_format_hotel_date(check_out)}. "
            "The nightly rates below are indicative only; the final quote is recalculated "
            "on the website before booking."
        )
    else:
        message = (
            "Here are matching active rooms from the configured Hotel Elara inventory. "
            "Share your dates for a date-specific availability check. "
            "Displayed rates are indicative demo inventory values."
        )

    payload: dict[str, Any] = {"rooms": cards, "message": message}
    if check_in:
        payload["checkIn"] = check_in
        payload["checkOut"] = check_out
    return payload


def _published_facilities(topic: str | None) -> dict[str, Any]:
    items = _query_all(
        IndexName=CONTENT_INDEX_NAME,
        KeyConditionExpression=Key("GSI1PK").eq("CONTENT#FACILITY"),
        FilterExpression=Attr("status").eq("PUBLISHED"),
    )
    if topic:
        wanted = topic.casefold().strip()
        items = [
            item for item in items
            if wanted in " ".join(
                str(item.get(key) or "")
                for key in ("name", "category", "summary")
            ).casefold()
        ]

    if not items:
        return {
            "message": (
                "I do not have a published facility entry for that topic yet. "
                "Please contact the concierge for the latest information."
            )
        }

    items.sort(key=lambda item: int(item.get("sortOrder") or 0))
    facilities = [
        {
            "name": str(item.get("name") or "Hotel facility")[:120],
            "summary": str(item.get("summary") or "")[:350],
        }
        for item in items[:5]
    ]
    details = "\n".join(f"{item['name']}: {item['summary']}" for item in facilities)
    return {"message": details, "facilities": facilities}


def _availability_followup(
    event: dict[str, Any],
    attributes: dict[str, str],
) -> tuple[dict[str, Any], bool]:
    """Continue a room search when a guest sends dates after the room list has closed."""
    transcript = str(event.get("inputTranscript") or "").strip()
    parsed_date = _parse_hotel_date(transcript)
    check_in = attributes.get("elarynPendingCheckIn")
    check_out = attributes.get("elarynPendingCheckOut")
    today = _hotel_today()

    if not check_in:
        if not parsed_date:
            return {
                "intent": "RoomAvailabilityIntent",
                "message": "Please enter your check-in date using DD/MM/YYYY, for example 09/12/2026.",
                "dateSlot": "CheckInDate",
            }, False
        if dt.date.fromisoformat(parsed_date) <= today:
            return {
                "intent": "RoomAvailabilityIntent",
                "message": (
                    f"Check-in must be a future date. Today at Hotel Elara is {_format_hotel_date(today.isoformat())}. "
                    "Please enter a future date using DD/MM/YYYY."
                ),
                "dateSlot": "CheckInDate",
            }, False
        attributes["elarynPendingCheckIn"] = parsed_date
        return {
            "intent": "RoomAvailabilityIntent",
            "message": f"Your check-in date is {_format_hotel_date(parsed_date)}. What is your check-out date?",
            "dateSlot": "CheckOutDate",
        }, False

    if not check_out:
        if not parsed_date:
            return {
                "intent": "RoomAvailabilityIntent",
                "message": "Please enter your check-out date using DD/MM/YYYY.",
                "dateSlot": "CheckOutDate",
            }, False
        if dt.date.fromisoformat(parsed_date) <= dt.date.fromisoformat(check_in):
            return {
                "intent": "RoomAvailabilityIntent",
                "message": (
                    f"Check-out must be after check-in ({_format_hotel_date(check_in)}). "
                    "Please enter a later date using DD/MM/YYYY."
                ),
                "dateSlot": "CheckOutDate",
            }, False
        attributes["elarynPendingCheckOut"] = parsed_date
        return {
            "intent": "RoomAvailabilityIntent",
            "message": "How many guests will be staying? Please enter a number from 1 to 12.",
        }, False

    guest_match = re.fullmatch(r"(\d{1,2})(?:\s+guests?)?", transcript, re.IGNORECASE)
    if not guest_match:
        return {
            "intent": "RoomAvailabilityIntent",
            "message": "Please enter the number of guests as a number from 1 to 12.",
        }, False

    guest_count = int(guest_match.group(1))
    if guest_count < 1 or guest_count > 12:
        return {
            "intent": "RoomAvailabilityIntent",
            "message": "Please enter a guest count between 1 and 12.",
        }, False

    slots = {
        "CheckInDate": {"value": {"originalValue": check_in, "interpretedValue": check_in}},
        "CheckOutDate": {"value": {"originalValue": check_out, "interpretedValue": check_out}},
        "NumberOfGuests": {"value": {"originalValue": str(guest_count), "interpretedValue": str(guest_count)}},
    }
    result = _find_rooms(slots, "RoomAvailabilityIntent")
    if result.get("rooms"):
        result["message"] += (
            " The website rechecks availability and the full price before a reservation is created."
        )
    result["intent"] = "RoomAvailabilityIntent"

    attributes.pop("elarynPendingAvailability", None)
    attributes.pop("elarynPendingCheckIn", None)
    attributes.pop("elarynPendingCheckOut", None)
    return result, True


ACTIVE_BOOKING_INTENTS = {
    "RoomAvailabilityIntent": ["CheckInDate", "CheckOutDate", "NumberOfGuests"],
    "ReservationIntent": ["CheckInDate", "CheckOutDate", "NumberOfGuests", "RoomCategory"],
}


def _slot_is_filled(slot: Any) -> bool:
    if not isinstance(slot, dict):
        return False
    value = slot.get("value") or {}
    return bool(
        value.get("interpretedValue")
        or value.get("originalValue")
        or value.get("resolvedValues")
    )


def _normalized_slot_date(slots: dict[str, Any], name: str) -> str | None:
    slot = slots.get(name) or {}
    value = slot.get("value") or {}
    original = value.get("originalValue")
    parsed = _parse_hotel_date(original)
    if parsed:
        return parsed
    interpreted = value.get("interpretedValue") or next(iter(value.get("resolvedValues") or []), None)
    return _parse_hotel_date(interpreted)


def _validate_booking_slots(
    intent_name: str,
    slots: dict[str, Any],
) -> tuple[str, str] | None:
    """Return (slot to re-collect, user-safe message) for the first invalid value."""
    if intent_name not in ACTIVE_BOOKING_INTENTS:
        return None

    check_in_slot = slots.get("CheckInDate")
    check_out_slot = slots.get("CheckOutDate")
    check_in = _normalized_slot_date(slots, "CheckInDate") if _slot_is_filled(check_in_slot) else None
    check_out = _normalized_slot_date(slots, "CheckOutDate") if _slot_is_filled(check_out_slot) else None
    today = _hotel_today()

    if _slot_is_filled(check_in_slot):
        if not check_in:
            return "CheckInDate", "Please enter a valid check-in date using DD/MM/YYYY."
        if dt.date.fromisoformat(check_in) <= today:
            return "CheckInDate", "Check-in must be a future date."

    if _slot_is_filled(check_out_slot):
        if not check_out:
            return "CheckOutDate", "Please enter a valid check-out date using DD/MM/YYYY."
        if check_in:
            start = dt.date.fromisoformat(check_in)
            end = dt.date.fromisoformat(check_out)
            if end <= start:
                return "CheckOutDate", "Check-out must be later than check-in."
            if (end - start).days > 31:
                return "CheckOutDate", "Maximum stay duration is 31 nights."

    guests_slot = slots.get("NumberOfGuests")
    if _slot_is_filled(guests_slot):
        guests_raw = _slot_value(slots, "NumberOfGuests")
        try:
            guests = int(guests_raw)
        except (TypeError, ValueError):
            return "NumberOfGuests", "Please enter a guest count between 1 and 12."
        if guests < 1 or guests > 12:
            return "NumberOfGuests", "Please enter a guest count between 1 and 12."

    return None


def _slot_prompt(slot_name: str) -> str:
    prompts = {
        "CheckInDate": "What date would you like to check in? (DD/MM/YYYY)",
        "CheckOutDate": "What date would you like to check out? (DD/MM/YYYY)",
        "NumberOfGuests": "How many guests will be staying? Please enter a number from 1 to 12.",
        "RoomCategory": "Which room category would you like? For example, Deluxe, Executive, or Suite.",
    }
    return prompts.get(slot_name, "Please provide the requested information.")


def _first_missing_booking_slot(intent_name: str, slots: dict[str, Any]) -> str | None:
    for slot_name in ACTIVE_BOOKING_INTENTS.get(intent_name, []):
        if not _slot_is_filled(slots.get(slot_name)):
            return slot_name
    return None


def _remember_booking_flow(
    intent_name: str,
    slots: dict[str, Any],
    attributes: dict[str, str],
) -> str | None:
    expected = ACTIVE_BOOKING_INTENTS[intent_name]
    compact_slots = {name: slots.get(name) for name in expected}
    attributes["elarynActiveIntent"] = intent_name
    attributes["elarynActiveSlots"] = json.dumps(compact_slots, ensure_ascii=False, separators=(",", ":"))
    next_slot = _first_missing_booking_slot(intent_name, compact_slots)
    if next_slot:
        attributes["elarynActiveSlot"] = next_slot
    else:
        attributes.pop("elarynActiveSlot", None)
    return next_slot


def _dialog_response(
    dialog_action: dict[str, Any],
    attributes: dict[str, str],
    message: str,
    intent_name: str,
    turn_id: str,
    slots: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload = {"message": message, "intent": intent_name, "turnId": turn_id}
    if dialog_action.get("type") == "ElicitSlot" and dialog_action.get("slotToElicit") in {
        "CheckInDate",
        "CheckOutDate",
    }:
        payload["dateSlot"] = dialog_action["slotToElicit"]
    attributes["elarynResponse"] = json.dumps(
        payload,
        ensure_ascii=False,
        separators=(",", ":"),
    )
    session_state: dict[str, Any] = {
        "dialogAction": dialog_action,
        "sessionAttributes": attributes,
    }
    if dialog_action.get("type") == "ElicitSlot":
        session_state["intent"] = {
            "name": intent_name,
            "state": "InProgress",
            "slots": slots or {},
        }
    return {
        "sessionState": session_state,
        "messages": [{"contentType": "PlainText", "content": message[:1000]}],
    }


def _resume_active_booking_flow(
    event: dict[str, Any],
    attributes: dict[str, str],
    turn_id: str,
) -> dict[str, Any] | None:
    intent_name = attributes.get("elarynActiveIntent")
    if intent_name not in ACTIVE_BOOKING_INTENTS:
        return None

    try:
        slots = json.loads(attributes.get("elarynActiveSlots") or "{}")
    except (TypeError, json.JSONDecodeError):
        slots = {}
    if not isinstance(slots, dict):
        slots = {}

    slot_name = attributes.get("elarynActiveSlot") or _first_missing_booking_slot(intent_name, slots)
    transcript = str(event.get("inputTranscript") or "").strip()

    # Recover common date and numeric answers when Lex routed an otherwise valid
    # slot answer to FallbackIntent. Other unexpected text is not stored as a slot.
    if slot_name in {"CheckInDate", "CheckOutDate"}:
        parsed_date = _parse_hotel_date(transcript)
        if parsed_date:
            slots[slot_name] = {
                "shape": "Scalar",
                "value": {
                    "originalValue": transcript,
                    "interpretedValue": parsed_date,
                    "resolvedValues": [parsed_date],
                },
            }
    elif slot_name == "NumberOfGuests":
        guest_match = re.fullmatch(r"(\d{1,2})(?:\s+guests?)?", transcript, re.IGNORECASE)
        if guest_match:
            guests = guest_match.group(1)
            slots[slot_name] = {
                "shape": "Scalar",
                "value": {
                    "originalValue": transcript,
                    "interpretedValue": guests,
                    "resolvedValues": [guests],
                },
            }

    invalid = _validate_booking_slots(intent_name, slots)
    if invalid:
        invalid_slot, message = invalid
        slots[invalid_slot] = None
        attributes["elarynActiveSlots"] = json.dumps(slots, ensure_ascii=False, separators=(",", ":"))
        attributes["elarynActiveSlot"] = invalid_slot
        return _dialog_response(
            {"type": "ElicitSlot", "slotToElicit": invalid_slot},
            attributes,
            message,
            intent_name,
            turn_id,
            slots,
        )

    next_slot = _first_missing_booking_slot(intent_name, slots)
    if next_slot:
        attributes["elarynActiveSlots"] = json.dumps(slots, ensure_ascii=False, separators=(",", ":"))
        attributes["elarynActiveSlot"] = next_slot
        message = f"I didn't catch that. {_slot_prompt(next_slot)}"
        return _dialog_response(
            {"type": "ElicitSlot", "slotToElicit": next_slot},
            attributes,
            message,
            intent_name,
            turn_id,
            slots,
        )

    # All required fields were recovered from the user's latest message.
    # Delegate the restored intent so Lex proceeds to its configured fulfillment hook.
    attributes["elarynActiveSlots"] = json.dumps(slots, ensure_ascii=False, separators=(",", ":"))
    return {
        "sessionState": {
            "dialogAction": {"type": "Delegate"},
            "intent": {
                "name": intent_name,
                "state": "ReadyForFulfillment",
                "slots": slots,
            },
            "sessionAttributes": attributes,
        }
    }


def _handle_dialog_code_hook(
    event: dict[str, Any],
    intent: dict[str, Any],
    attributes: dict[str, str],
    request_attributes: dict[str, Any],
    turn_id: str,
) -> dict[str, Any]:
    intent_name = intent.get("name") or "FallbackIntent"
    slots = intent.get("slots") or {}

    if intent_name == "FallbackIntent":
        if attributes.get("elarynPendingAvailability") == "true":
            payload, _ = _availability_followup(event, attributes)
            message = str(payload.get("message") or "Please provide your booking details.")
            payload_intent = payload.get("intent") or "RoomAvailabilityIntent"
            response = _dialog_response(
                {"type": "ElicitIntent"},
                attributes,
                message,
                payload_intent,
                turn_id,
            )
            if payload.get("rooms") is not None or payload.get("dateSlot") is not None:
                parsed = json.loads(attributes["elarynResponse"])
                parsed.update({
                    key: payload[key]
                    for key in ("rooms", "checkIn", "checkOut", "dateSlot")
                    if key in payload
                })
                attributes["elarynResponse"] = json.dumps(parsed, ensure_ascii=False, separators=(",", ":"), default=_json_default)
                response["sessionState"]["sessionAttributes"] = attributes
            return response

        resumed = _resume_active_booking_flow(event, attributes, turn_id)
        if resumed:
            return resumed

        attributes.pop("elarynActiveIntent", None)
        attributes.pop("elarynActiveSlots", None)
        attributes.pop("elarynActiveSlot", None)
        message = (
            "I didn't understand that request. I can help with rooms, availability, prices, "
            "reservations, hotel facilities, and hotel information. What would you like to do?"
        )
        response = _dialog_response(
            {"type": "ElicitIntent"},
            attributes,
            message,
            "FallbackIntent",
            turn_id,
        )
        parsed = json.loads(attributes["elarynResponse"])
        parsed["suggestions"] = [
            "Show me rooms",
            "Check room availability",
            "Room prices",
            "Hotel facilities",
            "Contact the concierge",
        ]
        attributes["elarynResponse"] = json.dumps(parsed, ensure_ascii=False, separators=(",", ":"))
        response["sessionState"]["sessionAttributes"] = attributes
        return response

    # A newly recognized intent supersedes an interrupted booking flow. This is
    # deliberate: switching to another request starts that request cleanly.
    if attributes.get("elarynActiveIntent") and attributes.get("elarynActiveIntent") != intent_name:
        attributes.pop("elarynActiveIntent", None)
        attributes.pop("elarynActiveSlots", None)
        attributes.pop("elarynActiveSlot", None)

    if intent_name in ACTIVE_BOOKING_INTENTS:
        invalid = _validate_booking_slots(intent_name, slots)
        if invalid:
            invalid_slot, message = invalid
            updated_slots = dict(slots)
            updated_slots[invalid_slot] = None
            attributes["elarynActiveIntent"] = intent_name
            attributes["elarynActiveSlots"] = json.dumps(updated_slots, ensure_ascii=False, separators=(",", ":"))
            attributes["elarynActiveSlot"] = invalid_slot
            return _dialog_response(
                {"type": "ElicitSlot", "slotToElicit": invalid_slot},
                attributes,
                message,
                intent_name,
                turn_id,
                updated_slots,
            )
        _remember_booking_flow(intent_name, slots, attributes)
    else:
        attributes.pop("elarynActiveIntent", None)
        attributes.pop("elarynActiveSlots", None)
        attributes.pop("elarynActiveSlot", None)
        if attributes.get("elarynPendingAvailability") == "true":
            attributes.pop("elarynPendingAvailability", None)
            attributes.pop("elarynPendingCheckIn", None)
            attributes.pop("elarynPendingCheckOut", None)

    return {
        "sessionState": {
            "dialogAction": {"type": "Delegate"},
            "intent": intent,
            "sessionAttributes": attributes,
        }
    }


def _fulfill(event: dict[str, Any]) -> dict[str, Any]:
    session_state = event.get("sessionState") or {}
    intent = session_state.get("intent") or {}
    intent_name = intent.get("name") or "FallbackIntent"
    slots = intent.get("slots") or {}
    request_attributes = event.get("requestAttributes") or {}
    authenticated = request_attributes.get("elaraAuthenticated") == "true"

    if intent_name == "GreetingIntent":
        return {
            "message": (
                f"Welcome to {HOTEL['name']}. I can help you explore rooms, check availability, "
                "compare indicative nightly rates, and find hotel information. What would you like to do?"
            ),
            "suggestions": [
                "Show me rooms",
                "Check room availability",
                "Room prices",
                "Hotel facilities",
            ],
        }

    if intent_name in {"RoomDiscoveryIntent", "RoomAvailabilityIntent", "RoomPriceIntent", "ReservationIntent"}:
        result = _find_rooms(slots, intent_name)
        if intent_name == "ReservationIntent" and result.get("rooms"):
            result["message"] += (
                " Select a room to continue on the Hotel Elara website. Sign in there, "
                "review the final quote, and confirm through the secure booking flow."
            )
        elif intent_name in {"RoomDiscoveryIntent", "RoomAvailabilityIntent"} and result.get("rooms"):
            result["message"] += (
                " The website rechecks availability and the full price before a reservation is created."
            )
        if intent_name == "RoomDiscoveryIntent" and result.get("rooms") and not result.get("checkIn"):
            result["message"] += (
                " You can type your check-in date now using DD/MM/YYYY."
            )
            result["suggestions"] = ["Check room availability", "Room prices", "Hotel facilities"]
        return result

    if intent_name == "BookingManagementIntent":
        action = (_slot_value(slots, "BookingAction") or "").casefold()
        if not authenticated:
            return {
                "message": (
                    "Please sign in to your Hotel Elara guest account first. "
                    "I can direct you to the secure account area, but I will not expose booking details in chat."
                ),
                "requiresLogin": True,
                "authenticated": False,
            }
        guidance = {
            "view": "Open Guest Account to view your bookings.",
            "modify": "Open Guest Account and submit your booking change request there.",
            "cancel": "Open Guest Account and confirm a cancellation there; the booking service applies the current policy.",
            "invoice": "Open the booking in Guest Account to view or download its invoice.",
            "payment": "Open the pending booking in Guest Account to continue through Razorpay Test Mode checkout.",
        }
        return {
            "message": guidance.get(
                action,
                "Open Guest Account to view or manage your bookings. The existing booking API verifies ownership and applies the current policy.",
            ),
            "authenticated": True,
            "bookingAction": action or None,
        }

    if intent_name == "BookingCancellationIntent":
        if not authenticated:
            return {
                "message": "Please sign in to your Hotel Elara guest account before managing a reservation.",
                "requiresLogin": True,
                "authenticated": False,
            }
        return {
            "message": (
                "I will not cancel a reservation from a chat message. Open Guest Account, "
                "select the booking, and confirm cancellation there. The booking service "
                "will enforce the current cancellation policy."
            ),
            "authenticated": True,
        }

    if intent_name == "HotelFacilitiesIntent":
        return _published_facilities(_slot_value(slots, "FacilityTopic"))

    if intent_name == "HotelInformationIntent":
        topic = (_slot_value(slots, "HotelTopic") or "").casefold()
        if topic == "location":
            message = f"{HOTEL['name']} is located at {HOTEL['address']}."
        elif topic == "contact":
            message = f"Contact the Hotel Elara concierge at {HOTEL['phone']} or {HOTEL['email']}."
        elif topic == "checkinout":
            message = f"Check-in is from {HOTEL['check_in']}; check-out is by {HOTEL['check_out']}."
        elif topic == "frontdesk":
            message = f"The Hotel Elara front desk is available {HOTEL['front_desk']}."
        else:
            message = (
                f"{HOTEL['name']} — {HOTEL['address']}. Check-in {HOTEL['check_in']}; "
                f"check-out {HOTEL['check_out']}. Front desk: {HOTEL['front_desk']}. "
                f"Contact: {HOTEL['phone']} or {HOTEL['email']}."
            )
        return {"message": message}

    if intent_name == "PaymentHelpIntent":
        return {
            "message": (
                "Hotel Elara checkout is configured for Razorpay Test Mode only. "
                "Do not share card numbers, CVVs, UPI PINs, passwords, or one-time passwords in this chat. "
                "Continue payment only through the secure checkout presented by the Hotel Elara website."
            )
        }

    if intent_name == "SupportContactIntent":
        return {
            "message": (
                f"For the Hotel Elara concierge, call {HOTEL['phone']} or email {HOTEL['email']}. "
                f"Hotel Elara is at {HOTEL['address']}."
            )
        }

    return {
        "message": (
            "I can help with rooms, availability, indicative nightly rates, reservations, "
            "guest account guidance, published facilities, and hotel information. "
            "Please tell me what you need."
        ),
        "suggestions": [
            "Show me rooms",
            "Check room availability",
            "Manage my booking",
            "Contact the concierge",
        ],
    }


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Handle an Amazon Lex V2 FulfillmentCodeHook invocation."""
    session_state = event.get("sessionState") or {}
    intent = session_state.get("intent") or {}
    intent_name = intent.get("name") or "FallbackIntent"
    original_attributes = session_state.get("sessionAttributes") or {}
    request_attributes = event.get("requestAttributes") or {}
    invocation_source = event.get("invocationSource")

    attributes = dict(original_attributes)
    turn_id = request_attributes.get("elaraTurnId", "")
    response_intent_name = intent_name

    if invocation_source == "DialogCodeHook":
        return _handle_dialog_code_hook(
            event,
            intent,
            attributes,
            request_attributes,
            turn_id,
        )

    try:
        if intent_name == "FallbackIntent" and attributes.get("elarynPendingAvailability") == "true":
            payload, followup_complete = _availability_followup(event, attributes)
            response_intent_name = "RoomAvailabilityIntent"
        else:
            payload = _fulfill(event)
            if intent_name in {"RoomDiscoveryIntent", "RoomPriceIntent"} and payload.get("rooms") and not payload.get("checkIn"):
                attributes["elarynPendingAvailability"] = "true"
                attributes.pop("elarynPendingCheckIn", None)
                attributes.pop("elarynPendingCheckOut", None)
            elif intent_name != "FallbackIntent":
                attributes.pop("elarynPendingAvailability", None)
                attributes.pop("elarynPendingCheckIn", None)
                attributes.pop("elarynPendingCheckOut", None)

        attributes.pop("elarynActiveIntent", None)
        attributes.pop("elarynActiveSlots", None)
        attributes.pop("elarynActiveSlot", None)
        payload["intent"] = payload.get("intent") or response_intent_name
        payload["authenticated"] = (
            payload.get("authenticated")
            if isinstance(payload.get("authenticated"), bool)
            else request_attributes.get("elaraAuthenticated") == "true"
        )
        if turn_id:
            payload["turnId"] = turn_id
        message = str(payload.get("message") or "I could not complete that request.")
        attributes["elarynResponse"] = json.dumps(
            payload,
            ensure_ascii=False,
            separators=(",", ":"),
            default=_json_default,
        )
        state = "Fulfilled"
    except ValueError as error:
        message = str(error)
        attributes["elarynResponse"] = json.dumps(
            {"message": message, "intent": response_intent_name, "turnId": turn_id},
            ensure_ascii=False,
            separators=(",", ":"),
        )
        state = "Fulfilled"
    except Exception as error:  # pragma: no cover - exercised in AWS integration tests
        # Log only the exception type and stack; never log request text, slots, cookies, or account data.
        print(f"Elaryn fulfillment dependency error: {type(error).__name__}")
        print(traceback.format_exc())
        message = (
            "The concierge cannot access the latest hotel information right now. "
            "Please try again or contact the concierge directly."
        )
        attributes["elarynResponse"] = json.dumps(
            {"message": message, "intent": response_intent_name, "turnId": turn_id},
            ensure_ascii=False,
            separators=(",", ":"),
        )
        state = "Failed"

    return {
        "sessionState": {
            "dialogAction": {"type": "Close"},
            "intent": {
                "name": intent_name,
                "state": state,
                "slots": intent.get("slots") or {},
            },
            "sessionAttributes": attributes,
        },
        "messages": [
            {
                "contentType": "PlainText",
                "content": message[:1000],
            }
        ],
    }
