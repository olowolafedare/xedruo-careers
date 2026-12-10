import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";

import { askXedrion } from "./client";
import type { XedrionFeature } from "./features";

/**
 * Builds the POST handler for one Xedrion feature: sign-in check, input
 * validation, the Xedrion call, and the feature's response shape.
 */
export function createXedrionFeatureHandler<Input>(feature: XedrionFeature<Input>) {
  return withCentralAuthErrors(async function POST(request: NextRequest) {
    const user = await requireApiUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const parsed = feature.parse(
      body && typeof body === "object" ? (body as Record<string, unknown>) : {},
    );
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await askXedrion(feature.buildRequest(parsed.input));
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(feature.toResponse(result.answer));
  });
}
