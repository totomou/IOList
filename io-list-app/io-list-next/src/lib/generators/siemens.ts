// Génération de variables PLC Siemens TIA Portal depuis les signaux de l'app.
// Deux formats : bloc SCL (DATA_BLOCK) ou XML (import Openness d'une table de variables).
import type { Signal, EsType } from "../domain";

export type AnalogType = "Real" | "Int" | "Word";

export interface SiemensGenOptions {
  analogType: AnalogType;
  includeUntagged: boolean;
  name: string;        // nom du DB (SCL) ou de la table (XML)
  tiaVersion: string;  // ex. "V17" (XML uniquement)
  types: EsType[];     // types d'E/S à générer (TOR_E, TOR_S, ANA_E, ANA_S)
}

export function siemensDataType(type: string, analogType: AnalogType): string {
  if (type === "TOR_E" || type === "TOR_S") return "Bool";
  return analogType; // ANA_E / ANA_S
}

/** Normalise l'adresse au format Siemens (%). Pour un analogique en Real, passe en double-mot (%IW→%ID, %QW→%QD). */
export function siemensAddress(adresse: string, type: string, analogType: AnalogType): string {
  let a = (adresse || "").trim();
  if (!a) return "";
  if (!a.startsWith("%")) a = "%" + a;
  const isAna = type === "ANA_E" || type === "ANA_S";
  if (isAna && analogType === "Real") {
    a = a.replace(/^(%[A-Za-z]+)W(\d)/, "$1D$2");
  }
  return a;
}

function uniqueName(base: string, seen: Set<string>): string {
  let n = base, k = 2;
  while (seen.has(n)) n = `${base}_${k++}`;
  seen.add(n);
  return n;
}

function pick(signals: Signal[], includeUntagged: boolean): Signal[] {
  return signals.filter((s) => includeUntagged || (s.tag && s.tag.trim()));
}

// ─── Format SCL « mapping » (DB IX/IW/QX/QW + fonctions d'affectation) ───────

interface Entry { name: string; isSpare: boolean; desc: string; addr: string; loc: string; }

function cleanAddr(adresse: string): string {
  return (adresse || "").replace(/^%/, "").trim();
}

// Nettoie un texte de commentaire : retours ligne → espace, espaces multiples réduits,
// tirets/espaces superflus en début et fin supprimés.
function cleanText(s?: string): string {
  return (s || "").replace(/\r?\n/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–—]+|[\s\-–—]+$/g, "").trim();
}

function addrSortKey(adresse: string): number {
  const m = cleanAddr(adresse).match(/(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  const byte = parseInt(m[1]);
  return m[2] !== undefined ? byte * 8 + parseInt(m[2]) : byte;
}

function spareName(addr: string, isAnalog: boolean): string {
  if (isAnalog) {
    const m = addr.match(/(\d+)/);
    return m ? `Sp${m[1]}` : "Sp";
  }
  const m = addr.match(/(\d+)\.(\d+)/);
  return m ? `Sp${m[1]}${m[2]}` : "Sp";
}

function buildEntries(signals: Signal[], types: string[], isAnalog: boolean): Entry[] {
  const seen = new Set<string>();
  return signals
    .filter((s) => types.includes(s.type))
    .sort((a, b) => addrSortKey(a.adresse) - addrSortKey(b.adresse))
    .map((s) => {
      const addr = cleanAddr(s.adresse);
      const hasTag = !!(s.tag && s.tag.trim());
      const name = uniqueName(hasTag ? s.tag.trim() : spareName(addr, isAnalog), seen);
      return { name, isSpare: !hasTag, desc: cleanText(s.description), addr, loc: cleanText(s.localisation) };
    });
}

// commentaire de membre : réserve → " Spare : adr", sinon localisation puis description
const cmtOf = (e: Entry) => (e.isSpare ? ` Spare : ${e.addr}` : `${e.loc ? `${e.loc} - ` : ""}${e.desc}`);

/**
 * Export SCL « mapping » : un DB par type d'E/S (IX, IW, QX, QW) + une fonction
 * d'affectation qui mappe chaque variable vers/depuis les tableaux image *_Tab.
 * Les voies sans tag deviennent des réserves « Sp{octet}{bit} ».
 */
export function genSclDb(signals: Signal[], opts: SiemensGenOptions): string {
  const has = (t: EsType) => opts.types.includes(t);
  const L: string[] = [];

  // ── DB IX (entrées TOR) ──
  if (has("TOR_E")) {
    const di = buildEntries(signals, ["TOR_E"], false);
    L.push(`DATA_BLOCK "IX"`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, `   STRUCT `);
    di.forEach((e) => L.push(`"${e.name}" : Bool;  //${cmtOf(e)}`));
    L.push(`   END_STRUCT;`, `END_DATA_BLOCK`, ``);
    L.push(`FUNCTION "Assign_IX" : Void`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, ``, `BEGIN`, ` //Mapping digital input to variable`);
    di.forEach((e, i) => L.push(`"IX"."${e.name}" := "IX_Tab".Val[${i}]; //${cmtOf(e)}`));
    L.push(`END_FUNCTION`, ``);
  }

  // ── DB IW (entrées ANA + défauts sonde) ──
  if (has("ANA_E")) {
    const ai = buildEntries(signals, ["ANA_E"], true);
    L.push(`DATA_BLOCK "IW"`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, `   STRUCT `);
    ai.forEach((e) => L.push(`"${e.name}" : REAL;  //${cmtOf(e)}`));
    L.push(``, `Flt : Struct   // Analog input Failure`);
    ai.forEach((e) => L.push(`"${e.name}" : BOOL;  //${cmtOf(e)} Failure`));
    L.push(``, `   END_STRUCT;`, `   END_STRUCT;`, `END_DATA_BLOCK`, ``);
    L.push(`FUNCTION "Assign_IW" : Void`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, ``, `BEGIN`, ` //Mapping Analog input to variable`);
    ai.forEach((e, i) => L.push(`"IW"."${e.name}" := "IW_Tab".Val[${i}]; //${cmtOf(e)}`));
    L.push(``, ` //mapping Failure array to variable`);
    ai.forEach((e, i) => L.push(`"IW".Flt."${e.name}" := "IW_Tab".Flt[${i}]; //${cmtOf(e)} failure`));
    L.push(``, `END_FUNCTION`, ``);
  }

  // ── DB QX (sorties TOR) ──
  if (has("TOR_S")) {
    const dq = buildEntries(signals, ["TOR_S"], false);
    L.push(`DATA_BLOCK "QX"`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, `   STRUCT `);
    dq.forEach((e) => L.push(`"${e.name}" : Bool;  //${cmtOf(e)}`));
    L.push(`   END_STRUCT;`, `END_DATA_BLOCK`, ``);
    L.push(`FUNCTION "Assign_QX" : Void`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, ``, `BEGIN`, ` //Mapping Digital output to variable`);
    dq.forEach((e, i) => L.push(`"QX_Tab".Val[${i}] := "QX"."${e.name}"; //${cmtOf(e)}`));
    L.push(`END_FUNCTION`, ``);
  }

  // ── DB QW (sorties ANA) ──
  if (has("ANA_S")) {
    const aq = buildEntries(signals, ["ANA_S"], true);
    L.push(`DATA_BLOCK "QW"`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, `   STRUCT `);
    aq.forEach((e) => L.push(`"${e.name}" : REAL;  //${cmtOf(e)}`));
    L.push(`   END_STRUCT;`, `END_DATA_BLOCK`, ``);
    L.push(`FUNCTION "Assign_QW" : Void`, ` { S7_Optimized_Access := 'FALSE' }`, `VERSION : 0.1`, ``, `BEGIN`, ` //Mapping Analog output to variable`);
    aq.forEach((e, i) => L.push(`"QW_Tab".Val[${i}] := "QW"."${e.name}"; //${cmtOf(e)}`));
    L.push(`END_FUNCTION`, ``);
  }

  return L.join("\r\n");
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Table de variables PLC au format XML d'import (Openness). */
export function genTiaTagXml(signals: Signal[], opts: SiemensGenOptions): string {
  const list = pick(signals, opts.includeUntagged).filter((s) => opts.types.includes(s.type as EsType));
  const seen = new Set<string>();
  let id = 0;
  const nextId = () => String(id++);
  const tableId = nextId();
  const tagsXml: string[] = [];

  for (const s of list) {
    const raw = (s.tag && s.tag.trim()) || `Tag_${s.adresse || s.voie}`;
    const name = uniqueName(raw, seen);
    const dt = siemensDataType(s.type, opts.analogType);
    const addr = siemensAddress(s.adresse, s.type, opts.analogType);
    const cmt = [s.description, s.localisation].filter(Boolean).join(" | ");
    const tagId = nextId();
    const cmtId = nextId();
    const itemId = nextId();
    tagsXml.push(
`      <SW.Tags.PlcTag ID="${tagId}" CompositionName="Tags">
        <AttributeList>
          <DataTypeName>${esc(dt)}</DataTypeName>
          <LogicalAddress>${esc(addr)}</LogicalAddress>
          <Name>${esc(name)}</Name>
        </AttributeList>
        <ObjectList>
          <MultilingualText ID="${cmtId}" CompositionName="Comment">
            <ObjectList>
              <MultilingualTextItem ID="${itemId}" CompositionName="Items">
                <AttributeList>
                  <Culture>fr-FR</Culture>
                  <Text>${esc(cmt)}</Text>
                </AttributeList>
              </MultilingualTextItem>
            </ObjectList>
          </MultilingualText>
        </ObjectList>
      </SW.Tags.PlcTag>`);
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<Document>
  <Engineering version="${esc(opts.tiaVersion)}" />
  <SW.Tags.PlcTagTable ID="${tableId}" CompositionName="TagTableGroup">
    <AttributeList>
      <Name>${esc(opts.name)}</Name>
    </AttributeList>
    <ObjectList>
${tagsXml.join("\n")}
    </ObjectList>
  </SW.Tags.PlcTagTable>
</Document>`;
}

export function countGeneratable(signals: Signal[], includeUntagged: boolean): number {
  return pick(signals, includeUntagged).length;
}
