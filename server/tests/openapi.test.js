import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const contract = JSON.parse(
  readFileSync(new URL("../../docs/api/openapi.json", import.meta.url), "utf8"),
);

function resolveLocalReference(reference) {
  assert.ok(
    reference.startsWith("#/"),
    `Expected an internal OpenAPI reference: ${reference}`,
  );
  return reference
    .slice(2)
    .split("/")
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"))
    .reduce((value, key) => {
      assert.ok(
        value && Object.hasOwn(value, key),
        `Unresolved OpenAPI reference: ${reference}`,
      );
      return value[key];
    }, contract);
}

function visitReferences(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.$ref === "string") resolveLocalReference(value.$ref);
  for (const child of Object.values(value)) visitReferences(child);
}

test("OpenAPI document has valid version, operations, responses, and local references", () => {
  assert.equal(contract.openapi, "3.1.0");
  assert.equal(contract.servers[0].url, "/api");

  const requiredPaths = [
    "/health",
    "/auth/register",
    "/auth/login",
    "/auth/login/verify-otp",
    "/auth/refresh",
    "/auth/logout",
    "/auth/me",
    "/rooms",
    "/rooms/{roomId}",
    "/rooms/{roomId}/availability",
    "/bookings",
    "/bookings/{bookingId}",
    "/bookings/{bookingId}/retry-payment",
    "/bookings/{bookingId}/simulate-payment",
    "/bookings/{bookingId}/cancel",
    "/admin/dashboard",
    "/admin/rooms",
    "/admin/rooms/{roomId}",
    "/admin/bookings",
    "/admin/bookings/{bookingId}",
    "/admin/bookings/{bookingId}/check-in",
    "/admin/bookings/{bookingId}/check-out",
    "/admin/bookings/{bookingId}/cancel",
    "/admin/bookings/{bookingId}/refund",
    "/admin/bookings/{bookingId}/status",
    "/admin/availability",
    "/admin/reports/revenue",
    "/admin/guests",
    "/admin/guests/{userId}",
    "/admin/guests/{userId}/status",
    "/admin/audit-logs",
    "/assets/public/{category}/{version}/{filename}",
  ];
  for (const path of requiredPaths) {
    assert.ok(contract.paths[path], `Missing API path ${path}`);
  }
  assert.equal(contract.paths["/bookings/{bookingId}/verify-payment"], undefined);
  assert.equal(contract.paths["/webhooks/razorpay"], undefined);

  const methods = new Set(["get", "post", "put", "patch", "delete"]);
  for (const [path, pathItem] of Object.entries(contract.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      assert.ok(
        operation.responses && Object.keys(operation.responses).length > 0,
        `Missing responses for ${method.toUpperCase()} ${path}`,
      );
    }
  }

  visitReferences(contract);
});

test("contract documents auth, errors, booking lifecycle, and unpaginated list behavior", () => {
  assert.equal(
    contract.components.securitySchemes.sessionCookie.name,
    "elara_session",
  );
  assert.equal(
    contract.components.securitySchemes.csrfHeader.name,
    "X-CSRF-Token",
  );
  assert.ok(contract.components.schemas.ErrorResponse.properties.error);
  assert.deepEqual(contract.components.schemas.Booking.properties.status.enum, [
    "PENDING_PAYMENT",
    "CONFIRMED",
    "CHECKED_IN",
    "CHECKED_OUT",
    "COMPLETED",
    "CANCELLED",
    "EXPIRED",
    "REFUND_PENDING",
    "REFUNDED",
    "PARTIALLY_REFUNDED",
  ]);
  assert.deepEqual(contract.components.schemas.Booking.properties.paymentStatus.enum, [
    "CREATED",
    "FAILED",
    "SIMULATED",
    "CAPTURED",
    "EXPIRED",
    "REFUND_PENDING",
    "REFUNDED",
    "PARTIALLY_REFUNDED",
  ]);
  assert.deepEqual(
    contract.components.schemas.SimulatedPaymentRequest.properties.outcome.enum,
    ["success", "failure"],
  );

  const guestBookings = contract.paths["/bookings"].get;
  assert.match(guestBookings.description, /caps this response at 100/);
  assert.equal(
    guestBookings.responses["200"].content["application/json"].schema.properties
      .bookings.maxItems,
    100,
  );

  const adminBookings = contract.paths["/admin/bookings"].get;
  assert.match(adminBookings.description, /cursor-paginated/i);
  assert.ok(adminBookings.parameters.some((p) => p.name === "cursor"));
  assert.ok(adminBookings.parameters.some((p) => p.name === "sortBy"));
});
