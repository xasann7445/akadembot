import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  LineRuleType,
  Packer,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  PageNumber,
  Paragraph,
  TableOfContents,
  TextRun,
} from "docx";
import { findDocTheme, type DocTheme } from "@akadembot/shared";
import { A4, BODY_SIZE, bodyParagraph, DEFAULT_STYLES, FONT, LINE_15, MARGINS } from "./common.js";

export interface ReferatLabels {
  work: string;
  subjectLine: string;
  topic: string;
  preparedBy: string;
  acceptedBy: string;
  contents: string;
  introduction: string;
  conclusion: string;
  references: string;
}

export interface ReferatDocument {
  theme: string;
  labels: ReferatLabels;
  ministry?: string;
  institution: string;
  title: string;
  student?: string;
  teacher?: string;
  city: string;
  year: number;
  /** Kirish, boʻlimlar va xulosa tartib bilan */
  sections: { title: string; paragraphs: string[] }[];
  references: string[];
  /** Adabiyotlar ostidagi kichik izoh */
  note?: string;
}

/** Mundarija taxmini uchun: render qilingan hujjatda oʻlchangan (LibreOffice, 14 pt, 1.5). */
const WORDS_PER_PAGE = 250;

const centered = (text: string, options: { bold?: boolean; size?: number; before?: number; after?: number } = {}) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: options.before ?? 0, after: options.after ?? 0 },
    children: [new TextRun({ text, bold: options.bold, size: options.size })],
  });

const rightBlock = (text: string, bold = false) =>
  new Paragraph({ indent: { left: 4500 }, children: [new TextRun({ text, bold })] });

function titlePage(doc: ReferatDocument): Paragraph[] {
  const { labels } = doc;
  const filled = [doc.ministry, doc.institution].filter(Boolean).length;
  return [
    ...(doc.ministry ? [centered(doc.ministry.toUpperCase(), { bold: true })] : []),
    centered(doc.institution.toUpperCase(), { bold: true }),
    centered(labels.subjectLine, { before: filled > 1 ? 800 : 1200 }),
    centered(labels.work.toUpperCase(), { bold: true, size: 52, before: 1200, after: 300 }),
    centered(`${labels.topic}: ${doc.title}`, { bold: true, size: 32, after: 1600 }),
    ...(doc.student ? [rightBlock(`${labels.preparedBy}:`, true), rightBlock(doc.student)] : []),
    ...(doc.teacher ? [rightBlock(`${labels.acceptedBy}:`, true), rightBlock(doc.teacher)] : []),
  ];
}

function headingStyle(theme: DocTheme) {
  return {
    id: "Heading1",
    name: "Heading 1",
    basedOn: "Normal",
    next: "Normal",
    quickFormat: true,
    run: { font: FONT, size: BODY_SIZE + 2, bold: true, color: theme.headingColor, allCaps: theme.upperHeadings },
    paragraph: {
      alignment: theme.centeredHeadings ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { before: 360, after: 240, line: LINE_15, lineRule: LineRuleType.AUTO },
      keepNext: true,
      outlineLevel: 0,
      ...(theme.rule ? { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: theme.headingColor, space: 4 } } } : {}),
    },
  };
}

const heading = (text: string, newPage = false) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: newPage, text });

/** Mundarijadagi taxminiy sahifa raqamlari (Word da "Yangilash" aniqlaydi). */
function estimateToc(doc: ReferatDocument) {
  let words = 0;
  const entries = doc.sections.map((section) => {
    const page = 3 + Math.floor(words / WORDS_PER_PAGE);
    words += section.paragraphs.join(" ").split(/\s+/).length + 20;
    return { title: section.title, level: 1, page };
  });
  // Adabiyotlar har doim yangi betdan boshlanadi.
  const last = entries.at(-1)?.page ?? 2;
  entries.push({ title: doc.labels.references, level: 1, page: Math.max(last + 1, 3 + Math.floor(words / WORDS_PER_PAGE)) });
  return entries;
}

export function referatDocx(doc: ReferatDocument): Promise<Buffer> {
  const theme = findDocTheme(doc.theme);
  const border = { style: BorderStyle.DOUBLE, size: 8, color: "1F2A44", space: 24 };

  const file = new Document({
    creator: "AkademBot",
    title: doc.title,
    styles: {
      ...DEFAULT_STYLES,
      paragraphStyles: [
        headingStyle(theme),
        { id: "TOC1", name: "toc 1", basedOn: "Normal", next: "Normal", paragraph: { spacing: { after: 80 }, rightTabStop: A4.width - MARGINS.left - MARGINS.right } },
      ],
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: A4,
            margin: MARGINS,
            ...(theme.frame
              ? {
                  borders: {
                    pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE },
                    pageBorderTop: border,
                    pageBorderBottom: border,
                    pageBorderLeft: border,
                    pageBorderRight: border,
                  },
                }
              : {}),
          },
        },
        footers: {
          // Shahar va yil titul varagʻining pastida turadi.
          first: new Footer({ children: [centered(`${doc.city} – ${doc.year}`)] }),
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })],
          }),
        },
        children: [
          ...titlePage(doc),
          // Mundarija sarlavhasi Heading uslubida emas, aks holda oʻzi ham roʻyxatga tushadi.
          new Paragraph({ pageBreakBefore: true, alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: doc.labels.contents.toUpperCase(), bold: true })] }),
          new TableOfContents(doc.labels.contents, { hyperlink: true, headingStyleRange: "1-1", cachedEntries: estimateToc(doc) }),
          ...doc.sections.flatMap((section, i) => [heading(section.title, i === 0), ...section.paragraphs.map(bodyParagraph)]),
          heading(doc.labels.references, true),
          ...doc.references.map(
            (entry, i) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { left: 567, hanging: 567 }, children: [new TextRun(`${i + 1}. ${entry}`)] }),
          ),
          ...(doc.note ? [new Paragraph({ spacing: { before: 240 }, children: [new TextRun({ text: doc.note, italics: true, size: 22 })] })] : []),
        ],
      },
    ],
  });

  return Packer.toBuffer(file);
}
