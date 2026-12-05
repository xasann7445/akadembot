import { AlignmentType, LineRuleType, Paragraph, TextRun } from "docx";

export const FONT = "Times New Roman";
export const BODY_SIZE = 28; // yarim punktda: 14 pt
export const LINE_15 = 360; // 1.5 interval
export const FIRST_LINE = 709; // 1.25 sm

/** Standart hoshiyalar (twip): chap 3 sm, oʻng 1.5 sm, tepa/past 2 sm. */
export const MARGINS = { left: 1701, right: 850, top: 1134, bottom: 1134 };
export const A4 = { width: 11906, height: 16838 };

export const DEFAULT_STYLES = {
  default: {
    document: {
      run: { font: FONT, size: BODY_SIZE },
      // lineRule boʻlmasa LibreOffice 360 ni "kamida 18 pt" deb oʻqiydi.
      paragraph: { spacing: { line: LINE_15, lineRule: LineRuleType.AUTO } },
    },
  },
};

export const bodyParagraph = (text: string) =>
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { firstLine: FIRST_LINE },
    children: [new TextRun(text)],
  });

/** Matnni abzaslarga boʻladi, Markdown qoldiqlarini tozalaydi. */
export const toParagraphs = (text: string): string[] =>
  text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*#{1,6}\s*/, "").replace(/\*\*(.+?)\*\*/g, "$1").trim())
    .filter(Boolean);
