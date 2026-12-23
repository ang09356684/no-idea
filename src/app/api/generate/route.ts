import { NextResponse } from "next/server";
import { generateItineraries } from "@/lib/generate";
import { parseGenerateRequest } from "@/lib/validate";

export async function POST(request: Request) {
  const body = parseGenerateRequest(await request.json().catch(() => null));
  if (!body) return NextResponse.json({ error: "invalid-request" }, { status: 400 });

  return NextResponse.json({ itineraries: generateItineraries(body) });
}
