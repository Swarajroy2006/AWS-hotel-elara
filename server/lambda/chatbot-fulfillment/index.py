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
        raise ValueError("Check-in and check-out must be valid dates in YYYY-MM-DD format.")

    if start.isoformat() != check_in or end.isoformat() != check_out:
        raise ValueError("Check-in and check-out must use YYYY-MM-DD format.")

    today = _hotel_today()
    if start <= today:
        raise ValueError("Check-in must be a future date.")
    if end <= start:
        raise ValueError("Check-out must be later than check-in.")

    count = (end - start).days
    if count > 98:
        raise ValueError("A reservation cannot exceed 98 nights.")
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
            f"unexpired hold from {check_in} to {check_out}. "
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
                "message": "Please enter your check-in date using DD/MM/YYYY or YYYY-MM-DD, for example 09/12/2026.",
            }, False
        if dt.date.fromisoformat(parsed_date) <= today:
            return {
                "intent": "RoomAvailabilityIntent",
                "message": (
                    f"Check-in must be a future date. Today at Hotel Elara is {today.isoformat()}. "
                    "Please enter a future date using DD/MM/YYYY or YYYY-MM-DD."
                ),
            }, False
        attributes["elarynPendingCheckIn"] = parsed_date
        return {
            "intent": "RoomAvailabilityIntent",
            "message": f"Your check-in date is {parsed_date}. What is your check-out date?",
        }, False

    if not check_out:
        if not parsed_date:
            return {
                "intent": "RoomAvailabilityIntent",
                "message": "Please enter your check-out date using DD/MM/YYYY or YYYY-MM-DD.",
            }, False
        if dt.date.fromisoformat(parsed_date) <= dt.date.fromisoformat(check_in):
            return {
                "intent": "RoomAvailabilityIntent",
                "message": f"Check-out must be after check-in ({check_in}). Please enter a later date.",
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
                " You can type your check-in date now; use DD/MM/YYYY or YYYY-MM-DD."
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

    # Existing Lex intents use an initial dialog code hook before slot collection.
    # Delegate that stage to Lex unchanged; run hotel logic only during fulfillment.
    if invocation_source == "DialogCodeHook":
        return {
            "sessionState": {
                "dialogAction": {"type": "Delegate"},
                "intent": intent,
                "sessionAttributes": original_attributes,
            }
        }

    attributes = dict(original_attributes)
    turn_id = request_attributes.get("elaraTurnId", "")
    response_intent_name = intent_name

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
