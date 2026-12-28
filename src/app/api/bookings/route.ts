import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyToken } from "@/lib/auth";
import { countNights } from "@/lib/payments";
import {
  cleanPhone,
  EMAIL_PATTERN,
  newAccessKey,
  setAccessCookie,
} from "@/lib/booking-access";

// Force dynamic rendering for this route
export const dynamic = "force-dynamic";

// Anyone may book, with or without an account. A signed-in guest's booking is
// tied to their account; everyone gets a private link (an access key) to come
// back to the booking and pay.
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "booking", 10, 3600);
  if (limited) return limited;

  const token = request.cookies.get("auth-token")?.value;
  const decoded = token ? verifyToken(token) : null;

  try {
    const body = await request.json();
    const propertyId = Number(body.propertyId);
    const checkIn = String(body.checkIn || "");
    const checkOut = String(body.checkOut || "");
    const guests = Number(body.guests);
    const guestName = String(body.guestName ?? decoded?.name ?? "").trim();
    const guestEmail = String(body.guestEmail ?? decoded?.email ?? "")
      .trim()
      .toLowerCase();
    const guestPhone = cleanPhone(body.guestPhone);

    if (guestName.length < 2 || guestName.length > 100) {
      return NextResponse.json(
        { error: "Please enter your full name" },
        { status: 400 }
      );
    }

    if (!EMAIL_PATTERN.test(guestEmail) || guestEmail.length > 200) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 }
      );
    }

    if (!guestPhone) {
      return NextResponse.json(
        { error: "Please enter a valid mobile number" },
        { status: 400 }
      );
    }

    if (!propertyId || !checkIn || !checkOut || !guests) {
      return NextResponse.json(
        { error: "Property, dates and guests are required" },
        { status: 400 }
      );
    }

    const nights = countNights(checkIn, checkOut);
    if (nights < 1) {
      return NextResponse.json(
        { error: "Check-out must be after check-in" },
        { status: 400 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    if (checkIn < today) {
      return NextResponse.json(
        { error: "Check-in cannot be in the past" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: property, error: propertyError } = await supabase
      .from("properties")
      .select("id, title, price, guests, status")
      .eq("id", propertyId)
      .maybeSingle();

    if (propertyError) {
      return NextResponse.json(
        { error: propertyError.message },
        { status: 500 }
      );
    }

    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    if (property.status !== "active") {
      return NextResponse.json(
        { error: "This property is not accepting bookings" },
        { status: 409 }
      );
    }

    if (guests > property.guests) {
      return NextResponse.json(
        { error: `This place sleeps up to ${property.guests} guests` },
        { status: 400 }
      );
    }

    // Without a way to pay, the guest would reach the payment page with
    // nothing to pay to.
    const { count: methodCount, error: methodsError } = await supabase
      .from("payment_methods")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);

    if (methodsError) {
      return NextResponse.json(
        {
          error:
            "The payment_methods table is missing. Run database/add-payment-methods.sql in the Supabase SQL Editor.",
        },
        { status: 500 }
      );
    }

    if (!methodCount) {
      return NextResponse.json(
        { error: "Bookings open once a payment method is set up. Please check back soon." },
        { status: 409 }
      );
    }

    // Pending requests hold their dates too, so two guests can't both be
    // waiting on the same nights. The database constraint in
    // database/add-booking-overlap-guard.sql backs this up for requests
    // that arrive at the same moment.
    const { data: clash, error: clashError } = await supabase
      .from("bookings")
      .select("id")
      .eq("property_id", property.id)
      .in("status", ["pending", "confirmed"])
      .lt("check_in", checkOut)
      .gt("check_out", checkIn)
      .limit(1);

    if (clashError) {
      return NextResponse.json({ error: clashError.message }, { status: 500 });
    }

    if (clash && clash.length > 0) {
      return NextResponse.json(
        { error: "Those dates are already booked. Please pick other dates." },
        { status: 409 }
      );
    }

    const access = newAccessKey();

    const { data: booking, error } = await supabase
      .from("bookings")
      .insert({
        property_id: property.id,
        user_id: decoded?.id ?? null,
        guest_name: guestName,
        guest_email: guestEmail,
        guest_phone: guestPhone,
        access_token_hash: access.hash,
        check_in: checkIn,
        check_out: checkOut,
        guests,
        nights,
        total_price: Number(property.price) * nights,
        status: "pending",
        payment_status: "awaiting_payment",
      })
      .select("id")
      .single();

    if (error) {
      // 23P01: the overlap constraint caught a booking made a moment earlier
      if (error.code === "23P01") {
        return NextResponse.json(
          { error: "Those dates are already booked. Please pick other dates." },
          { status: 409 }
        );
      }
      if (/guest_phone|access_token_hash/.test(error.message)) {
        return NextResponse.json(
          {
            error:
              "The bookings table is missing the guest columns. Run database/add-payment-methods.sql in the Supabase SQL Editor.",
          },
          { status: 500 }
        );
      }
      if (/user_id|payment_status|nights/.test(error.message)) {
        return NextResponse.json(
          {
            error:
              "The bookings table is missing the payment columns. Run database/add-booking-payments.sql in the Supabase SQL Editor.",
          },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const response = NextResponse.json(
      { booking, accessKey: access.key },
      { status: 201 }
    );
    setAccessCookie(response, booking.id, access.key);
    return response;
  } catch (error) {
    console.error("Booking error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
