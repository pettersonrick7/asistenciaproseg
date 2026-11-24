import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import type { ReceiptModel } from "@/features/reports/artifacts/receipt";
import {
  ARTIFACT_RENDERER_VERSION,
  RECEIPT_TEMPLATE_VERSION,
  type ArtifactSnapshot,
} from "@/features/reports/artifacts/types";

const FIXED_DOCUMENT_DATE = new Date("2000-01-01T00:00:00.000Z");
const LETTER: [number, number] = [612, 792];
const LANDSCAPE_LETTER: [number, number] = [792, 612];
const TEXT_COLOR = rgb(0.12, 0.15, 0.18);
const MUTED_COLOR = rgb(0.38, 0.42, 0.46);
const HEADER_COLOR = rgb(0.12, 0.29, 0.47);
const RULE_COLOR = rgb(0.78, 0.81, 0.84);
const FONT_DIRECTORY = path.join(
  process.cwd(),
  "src",
  "features",
  "reports",
  "artifacts",
  "fonts",
);

const embeddedFontBytes = Promise.all([
  readFile(path.join(FONT_DIRECTORY, "NotoSans-Regular.ttf")),
  readFile(path.join(FONT_DIRECTORY, "NotoSans-Bold.ttf")),
]);

type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
};

function safeText(value: string | null, fallback = "No capturado"): string {
  if (value === null || value.trim() === "") return fallback;
  return value
    .normalize("NFC")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u0000-\u001F\u007F]/g, "");
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const normalized = safeText(text);
  const paragraphs = normalized.split(/\r?\n/);
  const result: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) result.push(current);
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }
      let fragment = "";
      for (const character of word) {
        const next = `${fragment}${character}`;
        if (fragment && font.widthOfTextAtSize(next, size) > maxWidth) {
          result.push(fragment);
          fragment = character;
        } else {
          fragment = next;
        }
      }
      current = fragment;
    }
    if (current) result.push(current);
  }
  return result.length > 0 ? result : [""];
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  options: {
    font: PDFFont;
    size?: number;
    color?: ReturnType<typeof rgb>;
  },
) {
  page.drawText(safeText(text), {
    x,
    y,
    size: options.size ?? 9,
    font: options.font,
    color: options.color ?? TEXT_COLOR,
  });
}

function money(value: string, currency: string): string {
  return `${currency} ${Number(value).toFixed(2)}`;
}

async function createDocument(
  title: string,
  subject: string,
): Promise<{ document: PDFDocument; fonts: Fonts }> {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = await embeddedFontBytes;
  const regular = await document.embedFont(regularBytes, { subset: true });
  const bold = await document.embedFont(boldBytes, { subset: true });
  document.setTitle(title);
  document.setAuthor("Asistencia");
  document.setSubject(subject);
  document.setCreator("Asistencia");
  document.setProducer(`Asistencia ${ARTIFACT_RENDERER_VERSION}`);
  document.setKeywords(["nómina", "snapshot cerrado", "documento interno"]);
  document.setCreationDate(FIXED_DOCUMENT_DATE);
  document.setModificationDate(FIXED_DOCUMENT_DATE);
  return { document, fonts: { regular, bold } };
}

function ruleVersion(snapshot: ArtifactSnapshot): string {
  if (snapshot.parameter.version === null) return "No capturada";
  const schema =
    snapshot.parameter.schemaVersion === null
      ? ""
      : ` · esquema ${snapshot.parameter.schemaVersion}`;
  return `v${snapshot.parameter.version}${schema}`;
}

function drawSummaryHeader(
  page: PDFPage,
  snapshot: ArtifactSnapshot,
  fonts: Fonts,
  compact = false,
) {
  if (!compact) {
    drawText(page, "REGISTRO DE NÓMINA", 36, 574, {
      font: fonts.bold,
      size: 17,
      color: HEADER_COLOR,
    });
    drawText(
      page,
      `Periodo: ${snapshot.week.periodStart} a ${snapshot.week.periodEnd} · Moneda: ${snapshot.parameter.currency}`,
      36,
      552,
      { font: fonts.regular, size: 9 },
    );
    drawText(
      page,
      `Revisión: ${snapshot.week.calculationRevision} · Versión de reglas: ${ruleVersion(snapshot)} · Motor: ${snapshot.engineVersion}`,
      36,
      536,
      { font: fonts.regular, size: 8 },
    );
    drawText(page, `Identificador del snapshot: ${snapshot.snapshotId}`, 36, 520, {
      font: fonts.regular,
      size: 8,
    });
    drawText(
      page,
      `Checksum del snapshot: ${snapshot.snapshotChecksum}`,
      36,
      505,
      { font: fonts.regular, size: 7, color: MUTED_COLOR },
    );
    if (snapshot.employer.displayName) {
      drawText(page, `Empleador: ${snapshot.employer.displayName}`, 36, 490, {
        font: fonts.regular,
        size: 8,
      });
    }
  } else {
    drawText(
      page,
      `REGISTRO DE NÓMINA · ${snapshot.week.periodStart} a ${snapshot.week.periodEnd} · Revisión ${snapshot.week.calculationRevision}`,
      36,
      578,
      { font: fonts.bold, size: 9, color: HEADER_COLOR },
    );
    drawText(page, `Snapshot: ${snapshot.snapshotId}`, 36, 563, {
      font: fonts.regular,
      size: 7,
      color: MUTED_COLOR,
    });
  }

  const columns = [36, 130, 390, 500, 610, 756];
  const labels = ["Código", "Empleado", "Percepciones", "Deducciones", "Neto"];
  page.drawRectangle({
    x: 32,
    y: compact ? 526 : 462,
    width: 728,
    height: 24,
    color: rgb(0.91, 0.94, 0.97),
  });
  for (let index = 0; index < labels.length; index += 1) {
    drawText(page, labels[index], columns[index], compact ? 534 : 470, {
      font: fonts.bold,
      size: 8,
    });
  }
}

function drawSummaryFooter(
  page: PDFPage,
  fonts: Fonts,
  pageNumber: number,
  pageCount: number,
) {
  page.drawLine({
    start: { x: 36, y: 25 },
    end: { x: 756, y: 25 },
    thickness: 0.5,
    color: RULE_COLOR,
  });
  drawText(page, `Página ${pageNumber} de ${pageCount}`, 680, 12, {
    font: fonts.regular,
    size: 7,
    color: MUTED_COLOR,
  });
}

export async function renderPayrollSummaryPdf(
  snapshot: ArtifactSnapshot,
): Promise<Uint8Array> {
  const { document, fonts } = await createDocument(
    `Registro de nómina ${snapshot.week.periodStart} - ${snapshot.week.periodEnd}`,
    "Resumen imprimible de un snapshot de nómina cerrado",
  );
  let page = document.addPage(LANDSCAPE_LETTER);
  drawSummaryHeader(page, snapshot, fonts);

  let y = 438;
  for (const employee of snapshot.employees) {
    const line = snapshot.lines.find(
      (candidate) => candidate.employeeHrId === employee.id,
    );
    if (!line) continue;
    const nameLines = wrapText(employee.fullName, fonts.regular, 8, 245);
    const rowHeight = Math.max(24, nameLines.length * 10 + 10);
    if (y - rowHeight < 44) {
      page = document.addPage(LANDSCAPE_LETTER);
      drawSummaryHeader(page, snapshot, fonts, true);
      y = 500;
    }
    drawText(page, employee.employeeCode, 36, y, {
      font: fonts.regular,
      size: 8,
    });
    nameLines.forEach((name, index) => {
      drawText(page, name, 130, y - index * 10, {
        font: fonts.regular,
        size: 8,
      });
    });
    drawText(
      page,
      money(line.grossTotal, snapshot.parameter.currency),
      390,
      y,
      { font: fonts.regular, size: 8 },
    );
    drawText(
      page,
      money(line.deductionsTotal, snapshot.parameter.currency),
      500,
      y,
      { font: fonts.regular, size: 8 },
    );
    drawText(page, money(line.netTotal, snapshot.parameter.currency), 610, y, {
      font: fonts.regular,
      size: 8,
    });
    page.drawLine({
      start: { x: 36, y: y - rowHeight + 8 },
      end: { x: 756, y: y - rowHeight + 8 },
      thickness: 0.25,
      color: RULE_COLOR,
    });
    y -= rowHeight;
  }

  const totalsHeight = 30;
  if (y - totalsHeight < 44) {
    page = document.addPage(LANDSCAPE_LETTER);
    drawSummaryHeader(page, snapshot, fonts, true);
    y = 500;
  }
  page.drawRectangle({
    x: 32,
    y: y - totalsHeight + 5,
    width: 728,
    height: totalsHeight,
    color: rgb(0.95, 0.96, 0.97),
  });
  drawText(page, "TOTALES", 130, y - 5, { font: fonts.bold, size: 9 });
  drawText(
    page,
    money(snapshot.revision.grossTotal, snapshot.parameter.currency),
    390,
    y - 5,
    { font: fonts.bold, size: 8 },
  );
  drawText(
    page,
    money(snapshot.revision.deductionsTotal, snapshot.parameter.currency),
    500,
    y - 5,
    { font: fonts.bold, size: 8 },
  );
  drawText(
    page,
    money(snapshot.revision.netTotal, snapshot.parameter.currency),
    610,
    y - 5,
    { font: fonts.bold, size: 8 },
  );

  const pages = document.getPages();
  pages.forEach((currentPage, index) => {
    drawSummaryFooter(currentPage, fonts, index + 1, pages.length);
  });
  return document.save({ useObjectStreams: false });
}

function drawReceiptContinuationHeader(
  page: PDFPage,
  receipt: ReceiptModel,
  fonts: Fonts,
): number {
  drawText(page, receipt.title, 42, 748, {
    font: fonts.bold,
    size: 14,
    color: HEADER_COLOR,
  });
  const lines = wrapText(
    `${receipt.employee.fullName} · ${receipt.employee.employeeCode} · ${receipt.periodStart} a ${receipt.periodEnd}`,
    fonts.regular,
    8,
    510,
  );
  let y = 730;
  for (const line of lines) {
    drawText(page, line, 42, y, { font: fonts.regular, size: 8 });
    y -= 10;
  }
  const ruleY = y - 4;
  page.drawLine({
    start: { x: 42, y: ruleY },
    end: { x: 570, y: ruleY },
    thickness: 0.6,
    color: RULE_COLOR,
  });
  return ruleY - 20;
}

function drawReceiptHeader(
  page: PDFPage,
  receipt: ReceiptModel,
  fonts: Fonts,
): number {
  drawText(page, receipt.title, 42, 748, {
    font: fonts.bold,
    size: 16,
    color: HEADER_COLOR,
  });
  let y = 726;
  const fields = [
    {
      value: `Empleador: ${receipt.employerDisplayName ?? "No capturado en el snapshot"}`,
      size: 9,
    },
    {
      value: `Empleado: ${receipt.employee.fullName} · Código: ${receipt.employee.employeeCode}`,
      size: 9,
    },
    {
      value: `Puesto: ${receipt.employee.positionName ?? "No capturado en el snapshot"}`,
      size: 9,
    },
    {
      value: `Periodo: ${receipt.periodStart} a ${receipt.periodEnd} · Moneda: ${receipt.currency} · Revisión: ${receipt.calculationRevision}`,
      size: 8,
    },
  ];
  for (const field of fields) {
    const lines = wrapText(field.value, fonts.regular, field.size, 510);
    for (const line of lines) {
      drawText(page, line, 42, y, {
        font: fonts.regular,
        size: field.size,
      });
      y -= field.size + 2;
    }
    y -= 2;
  }
  const idLines = wrapText(
    `Identificador interno: ${receipt.internalReceiptId} · Snapshot: ${receipt.snapshotId}`,
    fonts.regular,
    7,
    510,
  );
  for (const line of idLines) {
    drawText(page, line, 42, y, {
      font: fonts.regular,
      size: 7,
      color: MUTED_COLOR,
    });
    y -= 9;
  }
  if (receipt.paymentDate) {
    drawText(page, `Fecha de pago verificada: ${receipt.paymentDate}`, 42, y, {
      font: fonts.regular,
      size: 8,
    });
    y -= 11;
  }
  const ruleY = y - 3;
  page.drawLine({
    start: { x: 42, y: ruleY },
    end: { x: 570, y: ruleY },
    thickness: 0.6,
    color: RULE_COLOR,
  });
  return ruleY - 20;
}

function drawReceiptFooter(
  page: PDFPage,
  receipt: ReceiptModel,
  fonts: Fonts,
  pageNumber: number,
  pageCount: number,
) {
  page.drawLine({
    start: { x: 42, y: 28 },
    end: { x: 570, y: 28 },
    thickness: 0.5,
    color: RULE_COLOR,
  });
  drawText(page, "Documento interno; no es un comprobante fiscal.", 42, 14, {
    font: fonts.regular,
    size: 7,
    color: MUTED_COLOR,
  });
  drawText(page, `Página ${pageNumber} de ${pageCount}`, 500, 14, {
    font: fonts.regular,
    size: 7,
    color: MUTED_COLOR,
  });
}

function drawReceiptSectionHeading(
  page: PDFPage,
  label: string,
  y: number,
  fonts: Fonts,
) {
  drawText(page, label, 42, y, { font: fonts.bold, size: 10 });
  page.drawLine({
    start: { x: 42, y: y - 5 },
    end: { x: 570, y: y - 5 },
    thickness: 0.5,
    color: RULE_COLOR,
  });
}

function drawReceiptItem(
  page: PDFPage,
  item: { conceptCode: string; description: string; amount: string },
  y: number,
  currency: string,
  fonts: Fonts,
): number {
  const descriptionLines = wrapText(item.description, fonts.regular, 8, 245);
  const height = Math.max(18, descriptionLines.length * 10 + 8);
  drawText(page, item.conceptCode, 42, y, { font: fonts.regular, size: 8 });
  descriptionLines.slice(0, 3).forEach((line, index) => {
    drawText(page, line, 150, y - index * 10, {
      font: fonts.regular,
      size: 8,
    });
  });
  drawText(page, money(item.amount, currency), 460, y, {
    font: fonts.regular,
    size: 8,
  });
  page.drawLine({
    start: { x: 42, y: y - height + 6 },
    end: { x: 570, y: y - height + 6 },
    thickness: 0.25,
    color: RULE_COLOR,
  });
  return height;
}

function drawReceiptTotals(
  page: PDFPage,
  receipt: ReceiptModel,
  y: number,
  fonts: Fonts,
) {
  const entries: Array<[string, string, boolean]> = [
    ["Total de percepciones", receipt.grossTotal, false],
    ["Total de deducciones", receipt.deductionsTotal, false],
    ["Neto", receipt.netTotal, true],
  ];
  for (const [label, amount, bold] of entries) {
    drawText(page, label, 300, y, {
      font: bold ? fonts.bold : fonts.regular,
      size: bold ? 10 : 9,
    });
    drawText(page, money(amount, receipt.currency), 460, y, {
      font: bold ? fonts.bold : fonts.regular,
      size: bold ? 10 : 9,
    });
    y -= bold ? 22 : 18;
  }
  return y;
}

function drawReceiptOnDocument(
  document: PDFDocument,
  fonts: Fonts,
  receipt: ReceiptModel,
  firstPage: PDFPage | null,
): void {
  let page = firstPage ?? document.addPage(LETTER);
  let y = drawReceiptHeader(page, receipt, fonts);

  const ensureSpace = (height: number) => {
    if (y - height >= 48) return;
    page = document.addPage(LETTER);
    y = drawReceiptContinuationHeader(page, receipt, fonts);
  };

  drawReceiptSectionHeading(page, "Percepciones", y, fonts);
  y -= 20;
  if (receipt.earnings.length === 0) {
    drawText(page, "Sin conceptos de percepción", 42, y, {
      font: fonts.regular,
      size: 8,
      color: MUTED_COLOR,
    });
    y -= 18;
  } else {
    for (const item of receipt.earnings) {
      const descriptionLines = wrapText(item.description, fonts.regular, 8, 245);
      const height = Math.max(18, descriptionLines.length * 10 + 8);
      ensureSpace(height);
      y -= drawReceiptItem(page, item, y, receipt.currency, fonts);
    }
  }

  y -= 8;
  ensureSpace(28);
  drawReceiptSectionHeading(page, "Deducciones", y, fonts);
  y -= 20;
  if (receipt.deductions.length === 0) {
    drawText(page, "Sin conceptos de deducción", 42, y, {
      font: fonts.regular,
      size: 8,
      color: MUTED_COLOR,
    });
    y -= 18;
  } else {
    for (const item of receipt.deductions) {
      const descriptionLines = wrapText(item.description, fonts.regular, 8, 245);
      const height = Math.max(18, descriptionLines.length * 10 + 8);
      ensureSpace(height);
      y -= drawReceiptItem(page, item, y, receipt.currency, fonts);
    }
  }

  y -= 8;
  ensureSpace(72);
  y = drawReceiptTotals(page, receipt, y, fonts);
}

export async function renderReceipt(
  receipt: ReceiptModel,
  templateVersion: string = RECEIPT_TEMPLATE_VERSION,
): Promise<Uint8Array> {
  if (receipt.templateVersion !== templateVersion) {
    throw new Error("La versión de plantilla del recibo no coincide con el renderer.");
  }
  const { document, fonts } = await createDocument(
    `${receipt.title} ${receipt.employee.employeeCode}`,
    "Recibo interno de nómina generado desde un snapshot cerrado",
  );
  drawReceiptOnDocument(document, fonts, receipt, null);
  const pages = document.getPages();
  pages.forEach((page, index) => {
    drawReceiptFooter(page, receipt, fonts, index + 1, pages.length);
  });
  return document.save({ useObjectStreams: false });
}

export async function renderReceiptBatch(
  receipts: ReceiptModel[],
  templateVersion: string = RECEIPT_TEMPLATE_VERSION,
): Promise<Uint8Array> {
  if (receipts.length === 0) {
    throw new Error("Un recibo por lote no puede contener una selección vacía.");
  }
  const { document, fonts } = await createDocument(
    "Recibos internos de nómina",
    "Lote de recibos internos generado desde un snapshot cerrado",
  );
  const pageRanges: Array<{ start: number; end: number; receipt: ReceiptModel }> = [];
  receipts.forEach((receipt, index) => {
    if (receipt.templateVersion !== templateVersion) {
      throw new Error("La versión de plantilla del recibo no coincide con el renderer.");
    }
    const start = document.getPageCount();
    const firstPage = index === 0 ? null : document.addPage(LETTER);
    drawReceiptOnDocument(document, fonts, receipt, firstPage);
    pageRanges.push({ start, end: document.getPageCount(), receipt });
  });
  const pages = document.getPages();
  for (const range of pageRanges) {
    for (let pageIndex = range.start; pageIndex < range.end; pageIndex += 1) {
      drawReceiptFooter(
        pages[pageIndex],
        range.receipt,
        fonts,
        pageIndex + 1,
        pages.length,
      );
    }
  }
  return document.save({ useObjectStreams: false });
}
