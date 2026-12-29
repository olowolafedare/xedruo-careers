import { NextResponse, type NextRequest } from "next/server";

import { confirmPaystackPayment } from "@/src/lib/badges/payments";
import { isPaystackSignature } from "@/src/lib/badges/paystack";

/** Paystack calls this even when the person closes the page before coming back. */
export async function POST(request: NextRequest) {
  const body = await request.text();
  if (!isPaystackSignature(body, request.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  try {
    const event = JSON.parse(body) as { event?: string; data?: { reference?: unknown } };
    if (event.event === "charge.success" && typeof event.data?.reference === "string") await confirmPaystackPayment(event.data.reference);
    return NextResponse.json({ received: true });
  } catch (error) {
    // Anything but 200 makes Paystack send it again later.
    console.error("Badge payment webhook failed:", error);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
}
