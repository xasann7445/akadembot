import { AlignmentType, Document, Footer, Packer, PageNumber, Paragraph, TextRun } from "docx";
import { A4, bodyParagraph, DEFAULT_STYLES, MARGINS } from "./common.js";

export async function essayDocx(input: { title: string; author?: string; paragraphs: string[] }): Promise<Buffer> {
  const document = new Document({
    creator: "AkademBot",
    title: input.title,
    styles: DEFAULT_STYLES,
    sections: [
      {
        properties: { page: { size: A4, margin: MARGINS } },
        footers: {
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })],
          }),
        },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: input.title, bold: true })] }),
          ...(input.author
            ? [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 240 }, children: [new TextRun({ text: input.author, italics: true })] })]
            : []),
          ...input.paragraphs.map(bodyParagraph),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}
