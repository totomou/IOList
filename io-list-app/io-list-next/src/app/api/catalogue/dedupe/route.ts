import { NextResponse } from "next/server";
import { dedupeCatalogue } from "@/lib/projectStore";
import { log } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const res = dedupeCatalogue();
  if (res.removed) {
    log(`Catalogue : ${res.removed} doublon(s) supprimé(s), ${res.remapped} référence(s) réaffectée(s)`, "SUCCESS", "catalogue");
  }
  return NextResponse.json(res);
}
