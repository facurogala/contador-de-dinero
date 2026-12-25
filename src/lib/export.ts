import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { ExpenseKind, Movement } from '../types/finance';
import { getLocalDateString } from './budget';

const MS_PER_DAY = 86_400_000;
const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
const WEEKDAY_NAMES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

interface PeriodTotals {
  income: number;
  expense: number;
}

export interface IsoWeekInfo {
  isoYear: number;
  week: number;
  startDate: string;
  endDate: string;
}

function formatYmd(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * ISO week info (weeks start on Monday, week 1 contains the first Thursday).
 */
export function getIsoWeekInfo(dateStr: string): IsoWeekInfo {
  const date = parseLocalDate(dateStr);
  const dayNumber = date.getUTCDay() || 7;
  const thursday = new Date(date.getTime());
  thursday.setUTCDate(thursday.getUTCDate() + 4 - dayNumber);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7
  );

  const monday = new Date(date.getTime());
  monday.setUTCDate(monday.getUTCDate() - (dayNumber - 1));
  const sunday = new Date(monday.getTime() + 6 * MS_PER_DAY);

  return {
    isoYear,
    week,
    startDate: formatYmd(monday),
    endDate: formatYmd(sunday),
  };
}

function emptyTotals(): PeriodTotals {
  return { income: 0, expense: 0 };
}

function addToTotals(totals: PeriodTotals, movement: Movement): void {
  if (movement.type === 'income') {
    totals.income += movement.amount;
  } else {
    totals.expense += movement.amount;
  }
}

function csvCell(value: string | number): string {
  const text = String(value ?? '');
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(cells: Array<string | number>): string {
  return cells.map(csvCell).join(';');
}

function expenseKindLabel(kind?: ExpenseKind): string {
  if (kind === 'hormiga') return 'Hormiga';
  if (kind === 'grande') return 'Grande';
  return 'Común';
}

function net(totals: PeriodTotals): number {
  return totals.income - totals.expense;
}

/**
 * Builds an Excel-friendly CSV (UTF-8, ';' separator, 'sep=;' hint) with
 * summaries by year, month, ISO week and day, plus the full movement detail.
 */
export function buildMovementsCsv(movements: Movement[]): string {
  const sorted = [...movements].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt - b.createdAt;
  });

  const yearTotals = new Map<number, PeriodTotals>();
  const monthTotals = new Map<string, PeriodTotals>();
  const weekTotals = new Map<string, PeriodTotals>();
  const dayTotals = new Map<string, PeriodTotals>();

  for (const movement of sorted) {
    const [yearStr, monthStr] = movement.date.split('-');
    const year = Number(yearStr);
    const isoWeek = getIsoWeekInfo(movement.date);
    const monthKey = `${yearStr}-${monthStr}`;
    const weekKey = `${isoWeek.isoYear}-${String(isoWeek.week).padStart(2, '0')}`;

    if (!yearTotals.has(year)) yearTotals.set(year, emptyTotals());
    addToTotals(yearTotals.get(year)!, movement);

    if (!monthTotals.has(monthKey)) monthTotals.set(monthKey, emptyTotals());
    addToTotals(monthTotals.get(monthKey)!, movement);

    if (!weekTotals.has(weekKey)) weekTotals.set(weekKey, emptyTotals());
    addToTotals(weekTotals.get(weekKey)!, movement);

    if (!dayTotals.has(movement.date)) dayTotals.set(movement.date, emptyTotals());
    addToTotals(dayTotals.get(movement.date)!, movement);
  }

  const lines: string[] = ['sep=;'];

  // Resumen anual
  lines.push('RESUMEN ANUAL');
  lines.push(csvRow(['Año', 'Ingresos', 'Gastos', 'Neto']));
  for (const [year, totals] of Array.from(yearTotals.entries()).sort(
    (a, b) => a[0] - b[0]
  )) {
    lines.push(
      csvRow([year, Math.round(totals.income), Math.round(totals.expense), Math.round(net(totals))])
    );
  }
  lines.push('');

  // Resumen mensual
  lines.push('RESUMEN MENSUAL');
  lines.push(csvRow(['Año', 'Mes N°', 'Mes', 'Ingresos', 'Gastos', 'Neto']));
  for (const [key, totals] of Array.from(monthTotals.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const [yearStr, monthStr] = key.split('-');
    const month = Number(monthStr);
    lines.push(
      csvRow([
        Number(yearStr),
        month,
        MONTH_NAMES[month - 1] ?? '',
        Math.round(totals.income),
        Math.round(totals.expense),
        Math.round(net(totals)),
      ])
    );
  }
  lines.push('');

  // Resumen semanal (semana ISO, lunes a domingo)
  lines.push('RESUMEN SEMANAL');
  lines.push(csvRow(['Año ISO', 'Semana', 'Desde', 'Hasta', 'Ingresos', 'Gastos', 'Neto']));
  for (const [key, totals] of Array.from(weekTotals.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const [isoYearStr, weekStr] = key.split('-');
    const week = Number(weekStr);
    const sampleDate = sorted.find((m) => {
      const info = getIsoWeekInfo(m.date);
      return info.isoYear === Number(isoYearStr) && info.week === week;
    })?.date;
    const range = sampleDate ? getIsoWeekInfo(sampleDate) : null;
    lines.push(
      csvRow([
        Number(isoYearStr),
        week,
        range?.startDate ?? '',
        range?.endDate ?? '',
        Math.round(totals.income),
        Math.round(totals.expense),
        Math.round(net(totals)),
      ])
    );
  }
  lines.push('');

  // Resumen diario
  lines.push('RESUMEN DIARIO');
  lines.push(
    csvRow([
      'Fecha',
      'Año',
      'Mes',
      'Semana',
      'Día',
      'Día de la semana',
      'Ingresos',
      'Gastos',
      'Neto',
    ])
  );
  for (const [date, totals] of Array.from(dayTotals.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const dateObj = parseLocalDate(date);
    const isoWeek = getIsoWeekInfo(date);
    lines.push(
      csvRow([
        date,
        dateObj.getUTCFullYear(),
        MONTH_NAMES[dateObj.getUTCMonth()] ?? '',
        isoWeek.week,
        dateObj.getUTCDate(),
        WEEKDAY_NAMES[dateObj.getUTCDay()] ?? '',
        Math.round(totals.income),
        Math.round(totals.expense),
        Math.round(net(totals)),
      ])
    );
  }
  lines.push('');

  // Detalle de movimientos
  lines.push('DETALLE DE MOVIMIENTOS');
  lines.push(
    csvRow([
      'Fecha',
      'Año',
      'Mes',
      'Semana',
      'Día',
      'Tipo',
      'Categoría',
      'Origen/Categoría',
      'Monto',
      'Ingreso',
      'Gasto',
      'Nota',
    ])
  );
  for (const movement of sorted) {
    const dateObj = parseLocalDate(movement.date);
    const isoWeek = getIsoWeekInfo(movement.date);
    const isIncome = movement.type === 'income';
    lines.push(
      csvRow([
        movement.date,
        dateObj.getUTCFullYear(),
        MONTH_NAMES[dateObj.getUTCMonth()] ?? '',
        isoWeek.week,
        dateObj.getUTCDate(),
        isIncome ? 'Ingreso' : 'Gasto',
        isIncome ? 'Ingreso' : expenseKindLabel(movement.expenseKind),
        movement.sourceOrCategory,
        isIncome ? movement.amount : -movement.amount,
        isIncome ? movement.amount : 0,
        isIncome ? 0 : movement.amount,
        movement.note ?? '',
      ])
    );
  }

  return `${lines.join('\r\n')}\r\n`;
}

function downloadOnWeb(filename: string, csv: string): void {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function isCancelError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return true;
  const message = error instanceof Error ? error.message : String(error);
  return /cancel/i.test(message);
}

/**
 * On supported browsers (Android Chrome, iOS Safari, etc.) opens the native
 * share sheet so the CSV can go straight to WhatsApp, social apps, mail or
 * Drive. Returns false when the Web Share API is not available for files.
 */
async function shareOnWeb(
  filename: string,
  csv: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  try {
    const file = new File(['\uFEFF' + csv], filename, {
      type: 'text/csv;charset=utf-8',
    });
    if (
      typeof navigator.canShare !== 'function' ||
      !navigator.canShare({ files: [file] })
    ) {
      return 'unsupported';
    }
    await navigator.share({
      title: 'Contador de Dinero - CSV',
      text: 'Movimientos y resumen de Contador de Dinero',
      files: [file],
    });
    return 'shared';
  } catch (error) {
    if (isCancelError(error)) return 'cancelled';
    return 'unsupported';
  }
}

export type ExportResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Exports all movements as a CSV file. On Android/iOS it writes the file to
 * the cache and opens the system share sheet (redes, WhatsApp, Excel, Drive);
 * on the web/PWA it uses the Web Share API when available and falls back to a
 * direct download otherwise.
 */
export async function exportMovementsCsv(
  movements: Movement[]
): Promise<ExportResult> {
  const csv = buildMovementsCsv(movements);
  const filename = `contador-de-dinero-${getLocalDateString()}.csv`;

  if (Capacitor.isNativePlatform()) {
    try {
      const file = await Filesystem.writeFile({
        path: filename,
        data: '\uFEFF' + csv,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'Contador de Dinero - CSV',
        dialogTitle: 'Compartir CSV en redes o guardar',
        files: [file.uri],
      });
      return 'shared';
    } catch (error) {
      if (isCancelError(error)) return 'cancelled';
      // If sharing is not available, try the browser download as a fallback.
      downloadOnWeb(filename, csv);
      return 'downloaded';
    }
  }

  const webResult = await shareOnWeb(filename, csv);
  if (webResult === 'shared' || webResult === 'cancelled') {
    return webResult;
  }

  downloadOnWeb(filename, csv);
  return 'downloaded';
}
