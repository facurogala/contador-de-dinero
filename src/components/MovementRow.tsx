import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react';
import type { Movement } from '../types/finance';
import { formatDateLabel, formatMoney } from '../lib/budget';

interface MovementRowProps {
  movement: Movement;
  today: string;
  showDate?: boolean;
  onDelete: (id: string) => void;
}

export const MovementRow: React.FC<MovementRowProps> = ({
  movement,
  today,
  showDate = false,
  onDelete,
}) => {
  const isIncome = movement.type === 'income';
  const kindBadge =
    !isIncome && movement.expenseKind === 'hormiga'
      ? { label: 'Hormiga', cls: 'badge-hormiga' }
      : !isIncome && movement.expenseKind === 'grande'
        ? { label: 'Grande', cls: 'badge-grande' }
        : null;

  return (
    <div className="movement-row">
      <div className={`movement-avatar ${isIncome ? 'avatar-income' : 'avatar-expense'}`}>
        {isIncome ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
      </div>

      <div className="movement-info">
        <div className="movement-top-line">
          <span className="movement-title">{movement.sourceOrCategory}</span>
          {kindBadge && <span className={`mini-badge ${kindBadge.cls}`}>{kindBadge.label}</span>}
        </div>
        <div className="movement-sub-line">
          {isIncome
            ? movement.note || 'Pago recibido'
            : `Gasto${movement.note ? ` · ${movement.note}` : ''}`}
          {showDate ? ` · ${formatDateLabel(movement.date, today)}` : ''}
        </div>
      </div>

      <div className="movement-right">
        <span className={`movement-amount ${isIncome ? 'text-income' : 'text-expense'}`}>
          {isIncome ? '+' : '-'}
          {formatMoney(movement.amount)}
        </span>
        <button
          type="button"
          className="delete-icon-btn"
          onClick={() => onDelete(movement.id)}
          aria-label="Eliminar movimiento"
          title="Eliminar"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
};
