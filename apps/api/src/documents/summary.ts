import { AlignmentType, Document, Footer, LineRuleType, Packer, PageNumber, Paragraph, TextRun } from "docx";
import type { SummaryResult } from "@akadembot/shared";
import { A4, FONT } from "./common.js";

const SIZE = 24; // 12 pt
const MARGINS = { left: 1701, right: 850, top: 1134, bottom: 1134 };
const spacing = { line: 276, lineRule: LineRuleType.AUTO };

const heading = (text: string) =>
  new Paragraph({
    keepNext: true,
    spacing: { before: 280, after: 100, ...spacing },
    children: [new TextRun({ text, bold: true, size: 28 })],
  });

const bullet = (text: string) =>
  new Paragraph({
    bullet: { level: 0 },
    alignment: AlignmentType.LEFT,
    spacing: { after: 60, ...spacing },
    children: [new TextRun(text)],
  });

/** Konspekt: sarlavhalar, punktlar, atamalar jadvalsiz roʻyxat va xulosa. */
export async function summaryDocx(input: Omit<SummaryResult, "words">): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200, ...spacing }, children: [new TextRun({ text: input.title, bold: true, size: 32 })] }),
  ];
  for (const section of input.sections) {
    children.push(heading(section.heading), ...section.points.map(bullet));
  }
  if (input.terms.length) {
    children.push(heading(input.termsLabel));
    for (const { term, definition } of input.terms) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 60, ...spacing },
          children: [new TextRun({ text: term, bold: true }), new TextRun(` — ${definition}`)],
        }),
      );
    }
  }
  children.push(heading(input.conclusionLabel));
  for (const line of input.conclusion) {
    children.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, ...spacing }, children: [new TextRun(line)] }));
  }

  const document = new Document({
    creator: "AkademBot",
    title: input.title,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: { page: { size: A4, margin: MARGINS } },
        footers: {
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })],
          }),
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(document);
}
