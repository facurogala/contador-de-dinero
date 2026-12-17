import { describe, expect, it } from 'vitest';
import { buildMovementsCsv, getIsoWeekInfo } from './export';
import type { Movement } from '../types/finance';

describe('getIsoWeekInfo', () => {
  it('computes ISO week numbers and Monday-Sunday ranges', () => {
    expect(getIsoWeekInfo('2026-12-14')).toEqual({
      isoYear: 2026,
      week: 51,
      startDate: '2026-12-14',
      endDate: '2026-12-20',
    });

    expect(getIsoWeekInfo('2025-12-31')).toEqual({
      isoYear: 2026,
      week: 1,
      startDate: '2025-12-29',
      endDate: '2026-01-04',
    });

    expect(getIsoWeekInfo('2026-01-01')).toEqual({
      isoYear: 2026,
      week: 1,
      startDate: '2025-12-29',
      endDate: '2026-01-04',
    });
  });
});

describe('buildMovementsCsv', () => {
  const movements: Movement[] = [
    {
      id: '1',
      type: 'income',
      amount: 1000,
      date: '2025-12-31',
      createdAt: 1,
      sourceOrCategory: 'Sueldo',
    },
    {
      id: '2',
      type: 'expense',
      amount: 500,
      date: '2026-01-01',
      createdAt: 2,
      sourceOrCategory: 'Comida',
      note: 'café; pan',
      expenseKind: 'normal',
    },
    {
      id: '3',
      type: 'income',
      amount: 2000,
      date: '2026-12-14',
      createdAt: 3,
      sourceOrCategory: 'Cliente',
    },
    {
      id: '4',
      type: 'expense',
      amount: 300,
      date: '2026-12-14',
      createdAt: 4,
      sourceOrCategory: 'Café',
      expenseKind: 'hormiga',
    },
  ];

  const csv = buildMovementsCsv(movements);
  const lines = csv.split('\r\n');

  it('starts with the Excel separator hint and has all sections', () => {
    expect(lines[0]).toBe('sep=;');
    expect(csv).toContain('RESUMEN ANUAL');
    expect(csv).toContain('RESUMEN MENSUAL');
    expect(csv).toContain('RESUMEN SEMANAL');
    expect(csv).toContain('RESUMEN DIARIO');
    expect(csv).toContain('DETALLE DE MOVIMIENTOS');
  });

  it('summarizes by year and month', () => {
    expect(csv).toContain('2025;1000;0;1000');
    expect(csv).toContain('2026;2000;800;1200');
    expect(csv).toContain('2025;12;Diciembre;1000;0;1000');
    expect(csv).toContain('2026;1;Enero;0;500;-500');
    expect(csv).toContain('2026;12;Diciembre;2000;300;1700');
  });

  it('summarizes by ISO week with its date range', () => {
    expect(csv).toContain('2026;1;2025-12-29;2026-01-04;1000;500;500');
    expect(csv).toContain('2026;51;2026-12-14;2026-12-20;2000;300;1700');
  });

  it('summarizes by day and details each movement', () => {
    expect(csv).toContain(
      '2026-12-14;2026;Diciembre;51;14;Lunes;2000;300;1700'
    );
    expect(csv).toContain(
      '2026-01-01;2026;Enero;1;1;Gasto;Común;Comida;-500;0;500;"café; pan"'
    );
    expect(csv).toContain(
      '2025-12-31;2025;Diciembre;1;31;Ingreso;Ingreso;Sueldo;1000;1000;0;'
    );
  });
});
