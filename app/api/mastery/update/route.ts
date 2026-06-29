// app/api/mastery/update/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  return NextResponse.json({ success: true, message: "Mastery update mock handler" });
}
