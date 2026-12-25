import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  PlusCircle,
  RotateCcw,
  Save,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { BudgetConfig, BudgetSummary, IncomeCategory, OverspendMode } from '../types/finance';
import {
  addDaysToDateString,
  formatAmountInput,
  formatDateLabel,
  formatMoney,
  getCycleDaysFromRemaining,
  getDaysUntilEndOfMonth,
  getLocalDateString,
  getRemainingDaysInclusive,
  parseAmountExpression,
  parseAmountInput,
  simulatePurchase,
} from '../lib/budget';
import { ConfirmModal } from './ConfirmModal';
import { OverspendModeSwitch } from './OverspendModeSwitch';

interface PlanTabProps {
  config: BudgetConfig;
  summary: BudgetSummary;
  incomeCategories: IncomeCategory[];
  onUpdateConfig: (next: BudgetConfig) => void;
  onUpdateOverspendMode: (mode: OverspendMode) => void;
  onUpdateSavingsGoal: (goal: number) => void;
  onLoadExample: () => void;
  onAddIncomeCategory: (name: string, amount: number) => void;
  onDeleteIncomeCategory: (id: string) => void;
  onResetAll: () => void;
}

export const PlanTab: React.FC<PlanTabProps> = ({
  config,
  summary,
  incomeCategories,
  onUpdateConfig,
  onUpdateOverspendMode,
  onUpdateSavingsGoal,
  onLoadExample,
  onAddIncomeCategory,
  onDeleteIncomeCategory,
  onResetAll,
}) => {
  const today = getLocalDateString();
  const [initialStr, setInitialStr] = useState(String(config.initialBalance || ''));
  const [goalStr, setGoalStr] = useState(String(config.savingsGoal || ''));
  const [remainingStr, setRemainingStr] = useState(
    String(getRemainingDaysInclusive(config.cycleStartDate, config.cycleDays, today))
  );
  const [startDate, setStartDate] = useState(config.cycleStartDate);
  const overspendMode: OverspendMode = config.overspendMode ?? 'adjustDaily';
  const [smallMaxStr, setSmallMaxStr] = useState(
    String(config.smallExpenseMax ?? 10_000)
  );
  const [largeMinStr, setLargeMinStr] = useState(
    String(config.largeExpenseMin ?? 50_000)
  );
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [goalSavedFeedback, setGoalSavedFeedback] = useState(false);

  const [simAmountStr, setSimAmountStr] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingConfig, setPendingConfig] = useState<BudgetConfig | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryAmountStr, setCategoryAmountStr] = useState('');

  useEffect(() => {
    setGoalStr(config.savingsGoal ? String(config.savingsGoal) : '');
  }, [config.savingsGoal]);

  useEffect(() => {
    setInitialStr(config.initialBalance ? String(config.initialBalance) : '');
    setRemainingStr(
      String(getRemainingDaysInclusive(config.cycleStartDate, config.cycleDays, today))
    );
    setStartDate(config.cycleStartDate);
    setSmallMaxStr(String(config.smallExpenseMax ?? 10_000));
    setLargeMinStr(String(config.largeExpenseMin ?? 50_000));
    // Deliberately ignores overspendMode and savingsGoal so changing them
    // never wipes unsaved edits in the rest of the budget form.
  }, [
    config.initialBalance,
    config.cycleStartDate,
    config.cycleDays,
    config.smallExpenseMax,
    config.largeExpenseMin,
    today,
  ]);

  const parsedInitial = parseAmountInput(initialStr);
  const parsedGoal = parseAmountInput(goalStr);
  const parsedRemaining = Math.max(
    1,
    Math.min(365, Number.parseInt(remainingStr.replace(/[^\d]/g, ''), 10) || 1)
  );
  const startDateInFuture = Boolean(startDate) && startDate > today;
  const effectiveStartDate = startDate && startDate <= today ? startDate : today;
  const parsedDays = getCycleDaysFromRemaining(effectiveStartDate, parsedRemaining, today);
  const previewEndDate = addDaysToDateString(effectiveStartDate, parsedDays - 1);

  const previewDaily = useMemo(() => {
    const spendable = parsedInitial + summary.totalIncome - config.savingsGoal;
    return spendable > 0 ? spendable / parsedDays : 0;
  }, [parsedInitial, summary.totalIncome, config.savingsGoal, parsedDays]);

  const simAmount = parseAmountInput(simAmountStr);
  const simulation = useMemo(() => {
    if (simAmount <= 0) return null;
    return simulatePurchase(summary, simAmount);
  }, [summary, simAmount]);

  const applyConfig = (nextConfig: BudgetConfig) => {
    onUpdateConfig(nextConfig);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2200);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSmallMax = Math.max(0, parseAmountInput(smallMaxStr));
    const parsedLargeMin = Math.max(parsedSmallMax, parseAmountInput(largeMinStr));
    const nextConfig: BudgetConfig = {
      ...config,
      initialBalance: parsedInitial,
      cycleStartDate: effectiveStartDate,
      cycleDays: parsedDays,
      smallExpenseMax: parsedSmallMax,
      largeExpenseMin: parsedLargeMin,
    };

    const hasChanges =
      nextConfig.initialBalance !== config.initialBalance ||
      nextConfig.cycleStartDate !== config.cycleStartDate ||
      nextConfig.cycleDays !== config.cycleDays ||
      nextConfig.smallExpenseMax !== (config.smallExpenseMax ?? 10_000) ||
      nextConfig.largeExpenseMin !== (config.largeExpenseMin ?? 50_000);

    if (!hasChanges) {
      applyConfig(nextConfig);
      return;
    }

    setPendingConfig(nextConfig);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSavingsGoal(Math.max(0, parsedGoal));
    setGoalSavedFeedback(true);
    setTimeout(() => setGoalSavedFeedback(false), 2200);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    onAddIncomeCategory(name, parseAmountExpression(categoryAmountStr));
    setCategoryName('');
    setCategoryAmountStr('');
  };

  const endOfMonthRemaining = getDaysUntilEndOfMonth(today);

  return (
    <div className="tab-content">
      {/* Purchase Simulator */}
      <div className="card">
        <div className="card-header-row">
          <div className="title-with-icon">
            <Calculator size={18} className="icon-green" />
            <h3 className="section-title">Simulador de compra</h3>
          </div>
        </div>
        <p className="card-subtitle">
          Probá cuánto podés gastar antes de comprar: te dice si entra en el día o con cuánto
          arrancás mañana si te pasás.
        </p>

        <div className="sim-input-row">
          <span className="sim-currency">$</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9.]*"
            className="text-input sim-input"
            placeholder="Ej: 100.000"
            value={formatAmountInput(simAmountStr)}
            onChange={(e) => setSimAmountStr(e.target.value.replace(/[^\d]/g, ''))}
          />
        </div>

        <div className="quick-chips">
          {[25000, 50000, 100000, 200000].map((val) => (
            <button
              key={val}
              type="button"
              className="chip-btn"
              onClick={() => setSimAmountStr(String(val))}
            >
              {formatMoney(val)}
            </button>
          ))}
        </div>

        {simulation && (
          <div
            className={`impact-banner ${
              simulation.exceedsEntireCycleBudget
                ? 'impact-danger'
                : simulation.fitsToday
                  ? 'impact-ok'
                  : 'impact-warn'
            }`}
          >
            <div>
              {simulation.fitsToday ? (
                <span>
                  Podés comprarlo hoy sin problemas. Te quedarían{' '}
                  <strong>{formatMoney(simulation.newAvailableToday)}</strong> para el resto del día.
                </span>
              ) : simulation.tomorrowAllowanceIfZeroToday > 0 ? (
                <span>
                  Hoy te pasás por{' '}
                  <strong>{formatMoney(Math.abs(simulation.newAvailableToday))}</strong>.{' '}
                  Mañana arrancás con{' '}
                  <strong>{formatMoney(simulation.tomorrowAllowanceIfZeroToday)}</strong> disponibles.
                </span>
              ) : (
                <span>
                  Con esta compra te quedás sin presupuesto para el resto del ciclo.
                </span>
              )}
              {simulation.exceedsEntireCycleBudget && (
                <div className="sim-extra-warning">
                  ¡Alerta! Supera tu presupuesto de todo el ciclo por{' '}
                  <strong>{formatMoney(simulation.cycleShortfall)}</strong> (afecta tu meta de ahorro).
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Savings goal: independent quick edit, leaves initial and current balance untouched */}
      <form className="card plan-form goal-quick-card" onSubmit={handleSaveGoal}>
        <div className="card-header-row">
          <div className="title-with-icon">
            <Target size={18} className="icon-green" />
            <h3 className="section-title">Meta de ahorro</h3>
          </div>
          <span className="instant-pill">Solo cambia la meta</span>
        </div>

        <div className="field-block">
          <label className="field-label">¿Cuánto querés ahorrar en este período? ($)</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9.]*"
            className="text-input"
            placeholder="Ej: 500.000"
            value={formatAmountInput(goalStr)}
            onChange={(e) => setGoalStr(e.target.value.replace(/[^\d]/g, ''))}
          />
          <span className="field-hint">
            Tu plata inicial ({formatMoney(summary.initialBalance)}) y tu saldo actual (
            {formatMoney(summary.currentBalance)}) no se modifican.
          </span>
        </div>

        <button type="submit" className="primary-submit-btn btn-income">
          <Save size={18} />
          {goalSavedFeedback ? '¡Meta actualizada!' : 'Guardar meta de ahorro'}
        </button>
      </form>

      {/* Overspend mode switcher (applies instantly, independent from the budget form) */}
      <div className="card mode-switch-card">
        <div className="card-header-row mode-switch-header">
          <div className="title-with-icon">
            <ArrowLeftRight size={18} className="icon-green" />
            <h3 className="section-title">Si te pasás un día</h3>
          </div>
          <span className="instant-pill">Se aplica al instante</span>
        </div>
        <div className="mode-option-row">
          <span
            className={`mode-option-label ${
              overspendMode === 'adjustDaily' ? 'is-active' : ''
            }`}
          >
            Bajar el tope
          </span>
          <OverspendModeSwitch mode={overspendMode} onChange={onUpdateOverspendMode} />
          <span
            className={`mode-option-label ${
              overspendMode === 'keepDaily' ? 'is-active' : ''
            }`}
          >
            Bloquear si me paso
          </span>
        </div>
        <span className="field-hint mode-switch-hint">
          {overspendMode === 'adjustDaily'
            ? 'El exceso se reparte entre los días que quedan y baja el tope diario.'
            : 'Si te pasás, no te deja gastar hasta que los días sin gastar recuperen el exceso.'}
        </span>
      </div>

      {/* Initial balance, cycle and classification settings */}
      <form className="card plan-form" onSubmit={handleSaveConfig}>
        <div className="card-header-row">
          <div className="title-with-icon">
            <Wallet size={18} className="icon-green" />
            <h3 className="section-title">Tu plata inicial y ciclo</h3>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={onLoadExample}
          >
            Cargar ejemplo
          </button>
        </div>

        <div className="field-block">
          <label className="field-label">Plata con la que arrancás ($)</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9.]*"
            className="text-input"
            placeholder="Ej: 1.000.000"
            value={formatAmountInput(initialStr)}
            onChange={(e) => setInitialStr(e.target.value.replace(/[^\d]/g, ''))}
          />
          <span className="field-hint">
            Los pagos nuevos que anotes se suman automáticamente arriba de esto.
          </span>
        </div>

        <div className="two-col-row">
          <div className="field-block">
            <label className="field-label">Inicio del ciclo</label>
            <input
              type="date"
              className="text-input"
              value={startDate}
              max={today}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="field-block">
            <label className="field-label">Días restantes (incluyendo hoy)</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className="text-input"
              value={remainingStr}
              onChange={(e) => setRemainingStr(e.target.value.replace(/[^\d]/g, ''))}
            />
          </div>
        </div>

        <div className="quick-chips">
          <button
            type="button"
            className={`chip-btn ${parsedRemaining === endOfMonthRemaining ? 'chip-selected' : ''}`}
            onClick={() => setRemainingStr(String(endOfMonthRemaining))}
          >
            Fin de mes ({endOfMonthRemaining}d)
          </button>
          {[7, 15, 30].map((d) => (
            <button
              key={d}
              type="button"
              className={`chip-btn ${parsedRemaining === d ? 'chip-selected' : ''}`}
              onClick={() => setRemainingStr(String(d))}
            >
              {d} días
            </button>
          ))}
        </div>

        <div className="field-hint">
          {startDateInFuture
            ? 'El ciclo no puede empezar después de hoy: se toma hoy como inicio. '
            : ''}
          Termina el {formatDateLabel(previewEndDate, today)} · {parsedDays} días en total desde el
          inicio.
        </div>

        <div className="field-block">
          <label className="field-label">Clasificación automática de gastos</label>
          <div className="two-col-row">
            <div className="field-block">
              <label className="field-label">Hormiga hasta ($)</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9.]*"
                className="text-input"
                placeholder="10.000"
                value={formatAmountInput(smallMaxStr)}
                onChange={(e) => setSmallMaxStr(e.target.value.replace(/[^\d]/g, ''))}
              />
            </div>
            <div className="field-block">
              <label className="field-label">Grande desde ($)</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9.]*"
                className="text-input"
                placeholder="50.000"
                value={formatAmountInput(largeMinStr)}
                onChange={(e) => setLargeMinStr(e.target.value.replace(/[^\d]/g, ''))}
              />
            </div>
          </div>
          <span className="field-hint">
            Ej: hasta {formatMoney(parseAmountInput(smallMaxStr))} es hormiga, desde{' '}
            {formatMoney(Math.max(parseAmountInput(smallMaxStr), parseAmountInput(largeMinStr)))} es
            grande; el resto, común. Se puede cambiar a mano al anotar.
          </span>
        </div>

        <div className="formula-preview">
          Tope diario promedio: <strong>{formatMoney(previewDaily)}/día</strong>
          <div className="formula-sub">
            ({formatMoney(parsedInitial + summary.totalIncome)} totales − {formatMoney(config.savingsGoal)} ahorro) ÷ {parsedDays} días
          </div>
          <div className="formula-sub">
            Equivale a <strong>{formatMoney(previewDaily * 7)}</strong> por semana.
          </div>
        </div>

        <button type="submit" className="primary-submit-btn btn-income">
          <Save size={18} />
          {savedFeedback ? '¡Cambios guardados!' : 'Guardar configuración'}
        </button>
      </form>

      {/* Custom income categories */}
      <div className="card">
        <div className="card-header-row">
          <div className="title-with-icon">
            <PlusCircle size={18} className="icon-green" />
            <h3 className="section-title">Categorías de ingresos</h3>
          </div>
        </div>
        <p className="card-subtitle">
          Creá tus servicios con su precio. Al anotar un pago elegís la categoría y el monto se
          completa solo.
        </p>

        {incomeCategories.length > 0 ? (
          <div className="income-cat-list">
            {incomeCategories.map((category) => (
              <div key={category.id} className="income-cat-row">
                <span className="income-cat-name">{category.name}</span>
                <span className="income-cat-amount">
                  {category.amount ? formatMoney(category.amount) : 'Sin precio fijo'}
                </span>
                <button
                  type="button"
                  className="delete-icon-btn"
                  onClick={() => onDeleteIncomeCategory(category.id)}
                  aria-label={`Eliminar ${category.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state small">
            Todavía no creaste categorías. Agregá tu primera asesoría o servicio.
          </div>
        )}

        <form className="income-cat-add" onSubmit={handleAddCategory}>
          <input
            type="text"
            className="text-input"
            placeholder="Ej: Asesoría PRG Coaching"
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
          />
          <div className="income-cat-add-row">
            <input
              type="text"
              inputMode="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="text-input"
              placeholder="Precio (ej: 72k o 72.000)"
              value={categoryAmountStr}
              onChange={(e) =>
                setCategoryAmountStr(e.target.value.replace(/[^\d.,kmKM]/g, ''))
              }
            />
            <button
              type="submit"
              className="btn-primary-small"
              disabled={!categoryName.trim()}
            >
              Agregar
            </button>
          </div>
        </form>
      </div>

      {/* Expense Breakdown & Reset */}
      <div className="card">
        <h3 className="section-title">Resumen de gastos del ciclo</h3>
        <div className="breakdown-list">
          <div className="breakdown-row">
            <span>Gastos hormiga</span>
            <strong className="text-hormiga">{formatMoney(summary.hormigaExpenses)}</strong>
          </div>
          <div className="breakdown-row">
            <span>Gastos comunes</span>
            <strong>{formatMoney(summary.normalExpenses)}</strong>
          </div>
          <div className="breakdown-row">
            <span>Compras grandes</span>
            <strong className="text-grande">{formatMoney(summary.grandeExpenses)}</strong>
          </div>
          <div className="breakdown-row breakdown-total">
            <span>Total gastado</span>
            <strong className="text-expense">{formatMoney(summary.totalExpenses)}</strong>
          </div>
        </div>

        <div className="reset-zone">
          <button
            type="button"
            className="btn-danger-outline"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={16} />
            Reiniciar ciclo y movimientos
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={pendingConfig !== null}
        title="¿Guardar cambios?"
        message="Vas a modificar tu plata inicial, los días del ciclo o la clasificación de gastos. Tu meta de ahorro no se toca. El tope diario se recalcula con los nuevos valores."
        confirmLabel="Sí, guardar cambios"
        onConfirm={() => {
          if (pendingConfig) {
            applyConfig(pendingConfig);
          }
          setPendingConfig(null);
        }}
        onCancel={() => setPendingConfig(null)}
      />

      <ConfirmModal
        isOpen={confirmReset}
        title="¿Reiniciar el objetivo?"
        message="Se van a borrar tu meta de ahorro, tu plata inicial, los movimientos y las categorías de ingresos."
        detail="Esta acción no se puede deshacer."
        confirmLabel="Sí, reiniciar todo"
        onConfirm={() => {
          onResetAll();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
