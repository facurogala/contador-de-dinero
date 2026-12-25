import React, { useMemo, useState } from 'react';
import { Share } from 'lucide-react';
import type { BudgetSummary, Movement } from '../types/finance';
import { formatDateLabel, formatMoney, getCycleDayIndex } from '../lib/budget';
import { exportMovementsCsv } from '../lib/export';
import { MovementRow } from './MovementRow';

type FilterMode = 'all' | 'income' | 'expense' | 'hormiga' | 'grande';

interface MovementsTabProps {
  movements: Movement[];
  summary: BudgetSummary;
  onDeleteMovement: (id: string) => void;
}

export const MovementsTab: React.FC<MovementsTabProps> = ({
  movements,
  summary,
  onDeleteMovement,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const handleExport = async () => {
    if (movements.length === 0 || exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const result = await exportMovementsCsv(movements);
      if (result === 'shared') {
        setExportMessage('CSV listo para compartir en redes o guardar.');
      } else if (result === 'downloaded') {
        setExportMessage('CSV descargado.');
      }
    } catch {
      setExportMessage('No se pudo exportar el CSV.');
    } finally {
      setExporting(false);
    }
  };

  const incomeByOrigin = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of movements) {
      if (m.type !== 'income' || m.date < summary.cycleStartDate) continue;
      map.set(m.sourceOrCategory, (map.get(m.sourceOrCategory) ?? 0) + m.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [movements, summary.cycleStartDate]);

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      if (filter === 'income') return m.type === 'income';
      if (filter === 'expense') return m.type === 'expense';
      if (filter === 'hormiga') return m.type === 'expense' && m.expenseKind === 'hormiga';
      if (filter === 'grande') return m.type === 'expense' && m.expenseKind === 'grande';
      return true;
    });
  }, [movements, filter]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, Movement[]>();
    for (const m of filtered) {
      const list = groups.get(m.date) ?? [];
      list.push(m);
      groups.set(m.date, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  // Daily allowance at the start of each date, using the prorated model.
  const allowanceByDate = useMemo(() => {
    const map = new Map<string, number>();
    const cycleDates = Array.from(
      new Set(
        movements
          .filter((m) => m.date >= summary.cycleStartDate)
          .map((m) => m.date)
      )
    ).sort();

    let expensesBefore = 0;
    for (const date of cycleDates) {
      const dayIndex = getCycleDayIndex(summary.cycleStartDate, date);
      const daysIncludingDate = Math.max(1, summary.totalDays - dayIndex + 1);
      const budget = summary.spendableTotal - expensesBefore;
      map.set(date, budget > 0 ? budget / daysIncludingDate : 0);
      expensesBefore += movements
        .filter((m) => m.type === 'expense' && m.date === date)
        .reduce((acc, m) => acc + m.amount, 0);
    }
    return map;
  }, [movements, summary.cycleStartDate, summary.totalDays, summary.spendableTotal]);

  return (
    <div className="tab-content">
      <div className="filter-bar">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'income', label: 'Pagos' },
            { id: 'expense', label: 'Gastos' },
            { id: 'hormiga', label: 'Hormiga' },
            { id: 'grande', label: 'Grandes' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip-btn ${filter === item.id ? 'chip-selected' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {incomeByOrigin.length > 0 && (filter === 'all' || filter === 'income') && (
        <div className="card">
          <div className="card-header-row">
            <h3 className="section-title">Pagos entrantes por origen</h3>
            <span className="text-income font-bold">{formatMoney(summary.totalIncome)}</span>
          </div>
          <div className="origin-list">
            {incomeByOrigin.map(([origin, total]) => (
              <div key={origin} className="origin-pill-row">
                <span className="origin-name">{origin}</span>
                <span className="origin-total text-income">+{formatMoney(total)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {groupedByDate.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            No hay movimientos para este filtro todavía.
          </div>
        </div>
      ) : (
        groupedByDate.map(([date, items]) => {
          const daySpent = items
            .filter((i) => i.type === 'expense')
            .reduce((acc, i) => acc + i.amount, 0);
          const dayIn = items
            .filter((i) => i.type === 'income')
            .reduce((acc, i) => acc + i.amount, 0);

          return (
            <div key={date} className="card day-group-card">
              <div className="day-group-header">
                <span className="day-group-title">{formatDateLabel(date, summary.today)}</span>
                <div className="day-group-totals">
                  {dayIn > 0 && (
                    <span className="text-income">+{formatMoney(dayIn)}</span>
                  )}
                  {daySpent > 0 && (
                    <span
                      className={
                        (allowanceByDate.get(date) ?? 0) > 0 &&
                        daySpent > (allowanceByDate.get(date) ?? 0)
                          ? 'text-expense'
                          : 'muted-text'
                      }
                    >
                      Gastado: {formatMoney(daySpent)}
                      {(allowanceByDate.get(date) ?? 0) > 0
                        ? ` / ${formatMoney(allowanceByDate.get(date) ?? 0)}`
                        : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="movement-list">
                {items.map((m) => (
                  <MovementRow
                    key={m.id}
                    movement={m}
                    today={summary.today}
                    onDelete={onDeleteMovement}
                  />
                ))}
              </div>
            </div>
          );
        })
      )}

      <div className="card export-card">
        <div className="card-header-row">
          <div className="title-with-icon">
            <Share size={18} className="icon-green" />
            <h3 className="section-title">Exportar para redes</h3>
          </div>
        </div>
        <p className="card-subtitle">
          Compartí un CSV con totales por año, mes, semana y día, más el detalle de cada
          movimiento (WhatsApp, redes, Excel o Drive).
        </p>
        <button
          type="button"
          className="primary-submit-btn btn-income export-btn"
          onClick={handleExport}
          disabled={exporting || movements.length === 0}
        >
          <Share size={18} />
          {exporting ? 'Generando CSV…' : 'Compartir CSV'}
        </button>
        {exportMessage && <div className="export-feedback">{exportMessage}</div>}
        {movements.length === 0 && (
          <div className="export-feedback">Todavía no hay movimientos para exportar.</div>
        )}
      </div>
    </div>
  );
};
