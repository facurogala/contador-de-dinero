import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Calendar,
  ArrowLeft,
} from 'lucide-react';
import type {
  BudgetConfig,
  BudgetSummary,
  ExpenseKind,
  IncomeCategory,
  MovementType,
} from '../types/finance';
import {
  addDaysToDateString,
  classifyExpense,
  formatDateLabel,
  formatMoney,
  getLocalDateString,
  parseAmountExpression,
  simulatePurchase,
} from '../lib/budget';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_ORIGINS } from '../lib/storage';

type SheetStep = 'amount' | 'detail';

interface MovementSheetProps {
  isOpen: boolean;
  initialType: MovementType;
  summary: BudgetSummary;
  config: BudgetConfig;
  incomeCategories: IncomeCategory[];
  onClose: () => void;
  onSave: (payload: {
    type: MovementType;
    amount: number;
    sourceOrCategory: string;
    date: string;
    note?: string;
    expenseKind?: ExpenseKind;
  }) => void;
}

export const MovementSheet: React.FC<MovementSheetProps> = ({
  isOpen,
  initialType,
  summary,
  config,
  incomeCategories,
  onClose,
  onSave,
}) => {
  const today = getLocalDateString();
  const yesterday = addDaysToDateString(today, -1);

  const [step, setStep] = useState<SheetStep>('amount');
  const [type, setType] = useState<MovementType>(initialType);
  const [amountRaw, setAmountRaw] = useState('');
  const [selectedSource, setSelectedSource] = useState('');
  const [expenseDescription, setExpenseDescription] = useState('');
  const [incomeDetail, setIncomeDetail] = useState('');
  const [expenseKind, setExpenseKind] = useState<ExpenseKind>('normal');
  const [date, setDate] = useState(today);
  const [error, setError] = useState('');

  const amountInputRef = useRef<HTMLInputElement>(null);
  const detailInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const animateContent = () => {
    const element = contentRef.current;
    if (!element || typeof element.animate !== 'function') return;
    element.animate(
      [
        { opacity: 0.35, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 170, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    );
  };

  const runWithSheetAnimation = (action: () => void) => {
    const sheet = sheetRef.current;
    if (!sheet || typeof sheet.animate !== 'function') {
      action();
      return;
    }

    const firstHeight = sheet.getBoundingClientRect().height;
    action();

    requestAnimationFrame(() => {
      const lastHeight = sheet.getBoundingClientRect().height;
      if (Math.abs(lastHeight - firstHeight) < 1) return;
      sheet.animate(
        [
          { height: `${firstHeight}px` },
          { height: `${lastHeight}px` },
        ],
        { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
      );
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    setStep('amount');
    setType(initialType);
    setAmountRaw('');
    setSelectedSource(initialType === 'income' ? 'Sueldo' : 'Comida');
    setExpenseDescription('');
    setIncomeDetail('');
    setExpenseKind('normal');
    setDate(getLocalDateString());
    setError('');
    const timer = setTimeout(() => {
      amountInputRef.current?.focus();
    }, 260);
    return () => clearTimeout(timer);
  }, [isOpen, initialType]);

  const numericAmount = useMemo(() => parseAmountExpression(amountRaw), [amountRaw]);

  const incomeOrigins = useMemo(() => {
    const merged = [
      ...incomeCategories.map((item) => item.name),
      ...DEFAULT_INCOME_ORIGINS,
    ];
    return Array.from(new Set(merged));
  }, [incomeCategories]);

  const simulation = useMemo(() => {
    if (type !== 'expense' || numericAmount <= 0) return null;
    return simulatePurchase(summary, numericAmount);
  }, [type, numericAmount, summary]);

  const incomeImpact = useMemo(() => {
    if (type !== 'income' || numericAmount <= 0) return null;
    // Same-day income first refills today's cap; only the surplus goes to future days.
    const gapToTodayCap = Math.max(
      0,
      summary.dailyBaseAllowance - summary.availableToday
    );
    const usedToday = Math.min(numericAmount, gapToTodayCap);
    const surplus = numericAmount - usedToday;
    return {
      usedToday,
      surplus,
      sameDay: date === today,
      coversAllToday:
        summary.todayExpenses > 0 && usedToday >= summary.todayExpenses,
      perDay: summary.daysRemaining > 0 ? surplus / summary.daysRemaining : 0,
      daysLeft: summary.daysRemaining,
    };
  }, [type, numericAmount, summary, date, today]);

  if (!isOpen) return null;

  const quickAdds =
    type === 'expense'
      ? [1000, 5000, 10000, 50000]
      : [10000, 50000, 100000, 500000];

  const categories = type === 'income' ? incomeOrigins : DEFAULT_EXPENSE_CATEGORIES;

  const updateAmount = (value: string) => {
    setAmountRaw(value);
    if (type === 'expense') {
      const parsed = parseAmountExpression(value);
      setExpenseKind(
        classifyExpense(parsed, config.smallExpenseMax, config.largeExpenseMin)
      );
    }
  };

  const handleQuickAdd = (delta: number) => {
    const next = numericAmount + delta;
    updateAmount(String(next));
    setError('');
  };

  const keepFocus = (event: React.MouseEvent) => {
    event.preventDefault();
  };

  const handleTypeSwitch = (nextType: MovementType) => {
    runWithSheetAnimation(() => {
      setType(nextType);
      setStep('amount');
      setAmountRaw('');
      setSelectedSource(nextType === 'income' ? 'Sueldo' : 'Comida');
      setExpenseDescription('');
      setIncomeDetail('');
      setExpenseKind('normal');
      setError('');
    });

    setTimeout(() => {
      amountInputRef.current?.focus();
      animateContent();
    }, 50);
  };

  const handleSelectSource = (item: string) => {
    setSelectedSource(item);
    setError('');

    if (type === 'expense') {
      setExpenseDescription('');
    } else {
      const preset = incomeCategories.find((category) => category.name === item);
      if (preset?.amount && preset.amount > 0) {
        setAmountRaw(String(preset.amount));
      }
    }

    // Keep the keyboard on the description field so Enter saves the movement.
    setTimeout(() => detailInputRef.current?.focus(), 50);
  };

  const handleQuickIncome = (category: IncomeCategory) => {
    setSelectedSource(category.name);
    setError('');

    if (category.amount && category.amount > 0) {
      runWithSheetAnimation(() => {
        setAmountRaw(String(category.amount));
        setStep('detail');
      });
      setTimeout(() => {
        detailInputRef.current?.focus();
        animateContent();
      }, 80);
      return;
    }

    amountInputRef.current?.focus();
  };

  const goToDetail = () => {
    if (numericAmount <= 0) {
      setError('Ingresá un monto mayor a 0.');
      amountInputRef.current?.focus();
      return;
    }
    setError('');
    runWithSheetAnimation(() => setStep('detail'));
    setTimeout(() => {
      detailInputRef.current?.focus();
      animateContent();
    }, 80);
  };

  const goToAmount = () => {
    setError('');
    runWithSheetAnimation(() => setStep('amount'));
    setTimeout(() => {
      amountInputRef.current?.focus();
      animateContent();
    }, 80);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (step === 'amount') {
      goToDetail();
      return;
    }

    const cleanSource =
      type === 'income'
        ? selectedSource.trim() || 'Otro ingreso'
        : expenseDescription.trim() || selectedSource.trim() || 'Varios';

    onSave({
      type,
      amount: numericAmount,
      sourceOrCategory: cleanSource,
      date,
      note: type === 'income' ? incomeDetail.trim() || undefined : undefined,
      expenseKind: type === 'expense' ? expenseKind : undefined,
    });
    onClose();
  };

  const dateLabel =
    date === today ? 'Hoy' : date === yesterday ? 'Ayer' : formatDateLabel(date, today);

  const descriptionValue = type === 'income' ? incomeDetail : expenseDescription;
  const handleDescriptionChange = (value: string) => {
    if (type === 'income') {
      setIncomeDetail(value);
    } else {
      setExpenseDescription(value);
      if (value.trim().length > 0) {
        setSelectedSource('');
      }
    }
    setError('');
  };

  const simClass = simulation?.exceedsEntireCycleBudget
    ? 'hint-danger'
    : simulation?.fitsToday
      ? 'hint-ok'
      : 'hint-warn';

  const submitLabel =
    step === 'amount'
      ? 'Continuar'
      : type === 'income'
        ? 'Guardar pago'
        : 'Guardar gasto';

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="bottom-sheet sheet-compact"
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />

        <div className="sheet-header">
          <div className="sheet-tabs">
            <button
              type="button"
              className={`sheet-tab ${type === 'expense' ? 'active-expense' : ''}`}
              onMouseDown={keepFocus}
              onClick={() => handleTypeSwitch('expense')}
            >
              <ArrowDownCircle size={18} />
              Gasto
            </button>
            <button
              type="button"
              className={`sheet-tab ${type === 'income' ? 'active-income' : ''}`}
              onMouseDown={keepFocus}
              onClick={() => handleTypeSwitch('income')}
            >
              <ArrowUpCircle size={18} />
              Pago recibido
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="sheet-form">
          <div className="sheet-scroll" ref={contentRef}>
            {step === 'amount' ? (
              <>
                <div className="amount-box">
                  <span className="amount-currency">$</span>
                  <input
                    ref={amountInputRef}
                    type="text"
                    inputMode="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="amount-input"
                    placeholder="0 · 40k"
                    value={amountRaw}
                    onChange={(e) => {
                      updateAmount(e.target.value.replace(/[^\d.,kmKM]/g, ''));
                      setError('');
                    }}
                  />
                </div>

                {numericAmount > 0 && (
                  <div className="amount-preview">= {formatMoney(numericAmount)}</div>
                )}

                <div className="quick-block">
                  <div className="quick-row-label">
                    {type === 'income' ? 'Cobros rápidos' : 'Montos rápidos'}
                  </div>
                  <div className="quick-chips chip-row">
                    {type === 'income' &&
                      incomeCategories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          className="chip-btn chip-quick-income"
                          onMouseDown={keepFocus}
                          onClick={() => handleQuickIncome(category)}
                        >
                          {category.name}
                          {category.amount ? ` · ${formatMoney(category.amount)}` : ''}
                        </button>
                      ))}
                    {quickAdds.map((val) => (
                      <button
                        key={val}
                        type="button"
                        className="chip-btn"
                        onMouseDown={keepFocus}
                        onClick={() => handleQuickAdd(val)}
                      >
                        +{formatMoney(val)}
                      </button>
                    ))}
                    {numericAmount > 0 && (
                      <button
                        type="button"
                        className="chip-btn chip-clear"
                        onMouseDown={keepFocus}
                        onClick={() => {
                          setAmountRaw('');
                          setExpenseKind('normal');
                        }}
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                </div>

                {simulation && (
                  <div className={`compact-hint ${simClass}`}>
                    {simulation.fitsToday ? (
                      <CheckCircle2 size={15} />
                    ) : simulation.exceedsEntireCycleBudget ? (
                      <AlertTriangle size={15} />
                    ) : (
                      <Info size={15} />
                    )}
                    <span>
                      {simulation.fitsToday ? (
                        <>
                          Entra en tu tope. Quedan{' '}
                          <strong>{formatMoney(simulation.newAvailableToday)}</strong> hoy.
                        </>
                      ) : simulation.exceedsEntireCycleBudget ? (
                        <>
                          Supera el margen por{' '}
                          <strong>{formatMoney(simulation.cycleShortfall)}</strong>.
                        </>
                      ) : simulation.tomorrowAllowanceIfZeroToday > 0 ? (
                        <>
                          Te pasás hoy. Mañana podés gastar{' '}
                          <strong>
                            {formatMoney(simulation.tomorrowAllowanceIfZeroToday)}
                          </strong>
                          .
                        </>
                      ) : (
                        <>
                          No queda presupuesto para el resto del ciclo.
                        </>
                      )}
                    </span>
                  </div>
                )}

                {type === 'income' && incomeImpact !== null && (
                  <div className="compact-hint hint-ok">
                    <CheckCircle2 size={15} />
                    <span>
                      Sumás <strong>{formatMoney(numericAmount)}</strong>.{' '}
                      {!incomeImpact.sameDay ? (
                        <>Se suma al presupuesto del ciclo.</>
                      ) : incomeImpact.daysLeft === 0 ? (
                        <>Queda como saldo del ciclo.</>
                      ) : incomeImpact.surplus > 0 ? (
                        <>
                          {incomeImpact.usedToday > 0
                            ? `Cubre ${formatMoney(incomeImpact.usedToday)} de hoy y suma `
                            : 'Suma '}
                          <strong>
                            +{formatMoney(incomeImpact.perDay)}/día
                          </strong>{' '}
                          en los {incomeImpact.daysLeft} días restantes.
                        </>
                      ) : (
                        <>
                          {incomeImpact.coversAllToday
                            ? 'Cubre el gasto de hoy.'
                            : 'Cubre parte del gasto de hoy.'}
                        </>
                      )}
                    </span>
                  </div>
                )}

                {error && <div className="form-error">{error}</div>}
              </>
            ) : (
              <>
                <div className="amount-summary-row">
                  <button
                    type="button"
                    className="icon-btn back-btn"
                    onClick={goToAmount}
                    aria-label="Volver al monto"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <span
                    className={`amount-summary ${
                      type === 'income' ? 'text-income' : 'text-expense'
                    }`}
                  >
                    {formatMoney(numericAmount)}
                  </span>
                  <span className="amount-summary-hint">
                    {type === 'income' ? 'Pago recibido' : 'Gasto'}
                  </span>
                </div>

                {type === 'expense' && (
                  <div className="segmented-3">
                    <button
                      type="button"
                      className={`seg-btn ${
                        expenseKind === 'hormiga' ? 'active-hormiga' : ''
                      }`}
                      onMouseDown={keepFocus}
                      onClick={() => setExpenseKind('hormiga')}
                    >
                      Hormiga
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${
                        expenseKind === 'normal' ? 'active-normal' : ''
                      }`}
                      onMouseDown={keepFocus}
                      onClick={() => setExpenseKind('normal')}
                    >
                      Común
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${
                        expenseKind === 'grande' ? 'active-grande' : ''
                      }`}
                      onMouseDown={keepFocus}
                      onClick={() => setExpenseKind('grande')}
                    >
                      Grande
                    </button>
                  </div>
                )}

                <div className="field-block">
                  <label className="field-label">
                    {type === 'income' ? 'Origen del pago' : '¿En qué gastaste?'}
                  </label>
                  <div className="quick-chips chip-row">
                    {categories.map((item) => {
                      const preset =
                        type === 'income'
                          ? incomeCategories.find((category) => category.name === item)
                          : undefined;
                      const isSelected =
                        type === 'income'
                          ? selectedSource === item
                          : !expenseDescription && selectedSource === item;

                      return (
                        <button
                          key={item}
                          type="button"
                          className={`chip-btn ${isSelected ? 'chip-selected' : ''}`}
                          onMouseDown={keepFocus}
                          onClick={() => handleSelectSource(item)}
                        >
                          {item}
                          {preset?.amount ? ` · ${formatMoney(preset.amount)}` : ''}
                        </button>
                      );
                    })}
                  </div>

                  {type === 'income' && (
                    <label className="field-label">Detalle (opcional)</label>
                  )}
                  <input
                    ref={detailInputRef}
                    type="text"
                    className="text-input"
                    placeholder={
                      type === 'income'
                        ? 'Ej: PRG Coaching Francisco'
                        : 'Escribí otra · ej: Licuadora'
                    }
                    value={descriptionValue}
                    onChange={(e) => handleDescriptionChange(e.target.value)}
                  />
                </div>

                {error && <div className="form-error">{error}</div>}
              </>
            )}
          </div>

          <div className="sheet-footer">
            <label className="date-selected-btn" title="Cambiar fecha">
              <Calendar size={16} />
              <span>{dateLabel}</span>
              <input
                type="date"
                className="date-native-hidden"
                value={date}
                onChange={(e) => setDate(e.target.value || today)}
                aria-label="Cambiar fecha"
              />
            </label>

            <button
              type="submit"
              className={`primary-submit-btn sheet-save-btn ${
                type === 'income' ? 'btn-income' : 'btn-expense'
              }`}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
