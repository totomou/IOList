import { NextResponse } from "next/server";
import { genAdresse } from "@/lib/adresse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const { marque, type_signal, rack, slot, voie } = await req.json();
  const adresse = genAdresse({
    marque,
    type_signal,
    rack: parseInt(String(rack)) || 0,
    slot: parseInt(String(slot)) || 0,
    voie: parseInt(String(voie)) || 0,
  });
  return NextResponse.json({ adresse });
}
