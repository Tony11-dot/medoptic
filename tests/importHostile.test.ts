import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { ImportRefused, importPatientsFile } from "../src/lib/importTests";

const HEADER = "first name,last name,id,date,notes,od sph\n";
const csv = (rows: string) => Buffer.from(HEADER + rows, "utf8");

async function zipOf(files: Record<string, string | Buffer>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [name, body] of Object.entries(files)) zip.file(name, body);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** A minimal one-sheet workbook whose rows are given as arrays of inline strings. */
async function xlsxOf(rows: string[][], extra: Record<string, string | Buffer> = {}): Promise<Buffer> {
  const sheet = rows
    .map((r, i) => `<row r="${i + 1}">${r.map((v, c) => `<c r="${String.fromCharCode(65 + c)}${i + 1}" t="inlineStr"><is><t>${v}</t></is></c>`).join("")}</row>`)
    .join("");
  return zipOf({ "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${sheet}</sheetData></worksheet>`, ...extra });
}

const refused = async (name: string, body: Buffer, status?: number) => {
  await assert.rejects(importPatientsFile(name, body), (e) => e instanceof ImportRefused && (status === undefined || e.status === status));
};

// ---- a normal file still works (so the refusals below are not just "everything fails") ------

test("a plain CSV imports", async () => {
  const out = await importPatientsFile("p.csv", csv("Dana,Levi,123456789,2025-01-02,note,-2.00\n"));
  assert.equal(out.patients.length, 1);
  assert.equal(out.patients[0].exams[0].results[0].table.od.sph, "-2.00"); // a real negative value is untouched
});

test("a plain XLSX imports", async () => {
  const out = await importPatientsFile("p.xlsx", await xlsxOf([["first name", "last name", "id"], ["Dana", "Levi", "123456789"]]));
  assert.equal(out.patients.length, 1);
});

// ---- oversized ----------------------------------------------------------------------

test("a CSV over its size cap is refused as too large", async () => {
  await refused("big.csv", Buffer.alloc(5 * 1024 * 1024 + 1, "a"), 413);
});

test("a zip-bomb workbook (tiny file, huge sheet) is refused, not inflated", async () => {
  // 100 MB of zeros deflates to about 100 KB.
  const bomb = await zipOf({ "xl/worksheets/sheet1.xml": Buffer.alloc(100 * 1024 * 1024) });
  assert.ok(bomb.length < 1024 * 1024, `the bomb should be small, was ${bomb.length}`);
  await refused("bomb.xlsx", bomb, 413);
});

test("a zip-bomb slide deck is refused as a whole", async () => {
  const deck = await zipOf({ "ppt/slides/slide1.xml": Buffer.alloc(100 * 1024 * 1024) });
  await refused("bomb.pptx", deck, 413);
});

test("a zip with thousands of parts is refused", async () => {
  const many: Record<string, string> = {};
  for (let i = 0; i < 2500; i++) many[`xl/junk/${i}.xml`] = "x";
  await refused("many.xlsx", await zipOf(many));
});

// ---- wrong type ---------------------------------------------------------------------

test("a file that is not what its extension says is refused", async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  await refused("photo.csv", png);
  await refused("photo.xlsx", png);
  await refused("photo.pptx", png);
  await refused("photo.accdb", png);
  await refused("notes.xlsx", Buffer.from("just some text"));
  await refused("deck.csv", await zipOf({ "ppt/slides/slide1.xml": "<x/>" })); // a zip named .csv
  await refused("data.accdb", await xlsxOf([["a"]])); // a workbook named .accdb
});

test("an Access file that carries the right header but is damaged is refused", async () => {
  const fake = Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from("Standard Jet DB\0"), Buffer.alloc(200, 1)]);
  await refused("broken.mdb", fake);
});

test("a damaged zip is refused", async () => {
  const good = await xlsxOf([["first name"], ["Dana"]]);
  await refused("cut.xlsx", good.subarray(0, Math.floor(good.length / 2)));
});

test("an unsupported extension imports nothing and says so", async () => {
  const out = await importPatientsFile("virus.exe", Buffer.from("MZ"));
  assert.deepEqual(out.patients, []);
  assert.match(out.warnings[0], /Unsupported file type/);
});

// ---- broken encoding ------------------------------------------------------------------

test("a CSV that is not valid UTF-8 is refused with a way forward", async () => {
  const latin1 = Buffer.concat([Buffer.from(HEADER), Buffer.from([0x44, 0xe9, 0x6e, 0x61]), Buffer.from(",Levi,123456789,2025-01-02,,\n")]);
  await assert.rejects(importPatientsFile("p.csv", latin1), /UTF-8/);
});

test("UTF-16 text and text with NUL bytes are refused", async () => {
  await refused("utf16.csv", Buffer.from("﻿" + HEADER, "utf16le"));
  await refused("nul.csv", Buffer.concat([csv("Dana,Levi,1,,,\n"), Buffer.from([0])]));
});

test("a UTF-8 file with a BOM and Hebrew text is fine", async () => {
  const out = await importPatientsFile("he.csv", Buffer.from("﻿שם פרטי,שם משפחה,ת.ז,תאריך\nדנה,לוי,123456789,02/01/2025\n", "utf8"));
  assert.equal(out.patients[0].firstName, "דנה");
});

// ---- formula cells -------------------------------------------------------------------

test("cells that begin with = + - or @ are kept as inert text, in CSV and XLSX alike", async () => {
  const hostile = ["=HYPERLINK(\"http://evil\",\"x\")", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\t=1+1"];
  const fromCsv = await importPatientsFile(
    "f.csv",
    csv(hostile.map((h, i) => `"${h.replace(/"/g, '""')}",Levi,10000000${i},2025-01-02,"${h.replace(/"/g, '""')}",\n`).join("")),
  );
  assert.equal(fromCsv.patients.length, 5);
  for (const p of fromCsv.patients) {
    assert.ok(p.firstName.startsWith("'"), `name ${p.firstName} should be neutralised`);
    assert.ok(p.exams[0].notes?.startsWith("'"), "note should be neutralised");
  }
  assert.match(fromCsv.warnings.join(" "), /10 cell\(s\) began with/);

  const fromXlsx = await importPatientsFile("f.xlsx", await xlsxOf([["first name", "last name", "id"], ["=cmd()", "@x", "123456789"]]));
  assert.equal(fromXlsx.patients[0].firstName, "'=cmd()");
  assert.equal(fromXlsx.patients[0].lastName, "'@x");
});

test("formula-looking prescription cells are neutralised too, real numbers are not", async () => {
  const out = await importPatientsFile("rx.csv", csv("Dana,Levi,123456789,2025-01-02,,=1+1\nNoa,Bar,223456789,2025-01-02,,+1.25\n"));
  const sph = (i: number) => out.patients[i].exams[0].results[0].table.od.sph;
  assert.equal(sph(0), "'=1+1");
  assert.equal(sph(1), "+1.25");
});

// ---- limits on what is kept ----------------------------------------------------------

test("absurdly long cells are cut to a sane length", async () => {
  const out = await importPatientsFile("long.csv", csv(`${"n".repeat(5000)},${"l".repeat(5000)},123456789,2025-01-02,${"x".repeat(9000)},\n`));
  const p = out.patients[0];
  assert.equal(p.firstName.length, 80);
  assert.equal(p.lastName.length, 80);
  assert.equal(p.exams[0].notes?.length, 2000);
});

test("an enormous number of rows keeps only the first 2000 records", async () => {
  const rows = Array.from({ length: 3000 }, (_, i) => `N${i},L,${String(100000000 + i)},2025-01-02,,\n`).join("");
  const out = await importPatientsFile("rows.csv", csv(rows));
  assert.equal(out.patients.length, 2000);
  assert.match(out.warnings.join(" "), /only the first 2000/);
});
