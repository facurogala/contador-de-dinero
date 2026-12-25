import React from 'react';
import {
  MinusCircle,
  PlusCircle,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  AlertCircle,
  PiggyBank,
  RefreshCw,
  PartyPopper,
  Info,
  CalendarDays,
  Activity,
  PieChart,
} from 'lucide-react';
import type {
  BudgetSummary,
  Movement,
  MovementType,
  OverspendMode,
} from '../types/finance';
import { formatDateLabel, formatMoney } from '../lib/budget';
import { MovementRow } from './MovementRow';
import { OverspendModeSwitch } from './OverspendModeSwitch';

interface TodayTabProps {
  summary: BudgetSummary;
  movements: Movement[];
  hasConfigured: boolean;
  onOpenSheet: (type: MovementType) => void;
  onGoToPlan: () => void;
  onLoadExample: () => void;
  onStartNewCycle: () => void;
  onDeleteMovement: (id: string) => void;
  onUpdateOverspendMode: (mode: OverspendMode) => void;
}

export const TodayTab: React.FC<TodayTabProps> = ({
  summary,
  movements,
  hasConfigured,
  onOpenSheet,
  onGoToPlan,
  onLoadExample,
  onStartNewCycle,
  onDeleteMovement,
  onUpdateOverspendMode,
}) => {
  const todayMovements = movements.filter((m) => m.date === summary.today);
  const recentMovements =
    todayMovements.length > 0 ? todayMovements : movements.slice(0, 5);

  const isBlockedToday = summary.overspendMode === 'keepDaily' && summary.isBlocked;
  const isNegativeToday = summary.availableToday < 0 || isBlockedToday;
  const isTightToday =
    !isNegativeToday &&
    summary.dailyBaseAllowance > 0 &&
    summary.availableToday < summary.dailyBaseAllowance * 0.3;

  const heroStatusClass = isNegativeToday
    ? 'hero-danger'
    : isTightToday
      ? 'hero-warn'
      : 'hero-ok';

  const spendableUsedRatio =
    summary.spendableTotal > 0
      ? Math.min(100, Math.max(0, (summary.totalExpenses / summary.spendableTotal) * 100))
      : summary.totalExpenses > 0
        ? 100
        : 0;

  const showOnboardingCard =
    !hasConfigured && summary.totalCapital === 0 && summary.totalExpenses === 0;

  const clampPct = (n: number) => Math.min(100, Math.max(0, n));
  const daysProgressPct =
    summary.totalDays > 0 ? clampPct((summary.daysElapsed / summary.totalDays) * 100) : 0;
  const goalProgressPct =
    summary.savingsGoal > 0 ? clampPct((summary.currentBalance / summary.savingsGoal) * 100) : 0;
  const expenseBreakdown = [
    {
      key: 'hormiga',
      label: 'Hormiga',
      value: summary.hormigaExpenses,
      pct:
        summary.totalExpenses > 0
          ? clampPct((summary.hormigaExpenses / summary.totalExpenses) * 100)
          : 0,
    },
    {
      key: 'normal',
      label: 'Normal',
      value: summary.normalExpenses,
      pct:
        summary.totalExpenses > 0
          ? clampPct((summary.normalExpenses / summary.totalExpenses) * 100)
          : 0,
    },
    {
      key: 'grande',
      label: 'Grande',
      value: summary.grandeExpenses,
      pct:
        summary.totalExpenses > 0
          ? clampPct((summary.grandeExpenses / summary.totalExpenses) * 100)
          : 0,
    },
  ];

  const goalMet = summary.currentBalance >= summary.savingsGoal;
  const goalGap = Math.max(0, summary.savingsGoal - summary.currentBalance);

  // Shown to the user including today, matching the "Días restantes" field in Plan.
  const daysLeftInclusive = Math.max(1, summary.daysRemaining + 1);
  // What the money left really supports per day from here on. It differs from
  // the flat plan (baseDailyAllowance) when past days already ran a deficit.
  const remainingDailyAverage =
    Math.max(0, summary.spendableRemaining) / daysLeftInclusive;
  const originalDailyAllowance = summary.baseDailyAllowance;
  const dailyRateAdjustment = summary.carryOverFromPreviousDays / daysLeftInclusive;
  const incomeUsedToday = Math.min(summary.todayIncome, summary.todayExpenses);
  const incomeSurplusToday = Math.max(0, summary.todayIncome - summary.todayExpenses);
  const incomePerFutureDay =
    summary.daysRemaining > 0 ? incomeSurplusToday / summary.daysRemaining : 0;
  const isRecoveringToday =
    summary.overspendMode === 'keepDaily' &&
    summary.carryOverFromPreviousDays < 0 &&
    !isBlockedToday;
  const futureCapDrop = summary.dailyBaseAllowance - summary.futureDailyAllowance;
  const showFutureCapDrop =
    summary.overspendMode === 'adjustDaily' &&
    summary.availableToday < 0 &&
    futureCapDrop >= 1;

  return (
    <div className="tab-content">
      {showOnboardingCard && (
        <div className="card setup-card">
          <div className="setup-header">
            <Sparkles size={20} className="setup-icon" />
            <div>
              <h2 className="card-title">Arrancá en 10 segundos</h2>
              <p className="card-subtitle">
                Cargá tu plata inicial y cuánto querés ahorrar para saber cuánto podés gastar por día.
              </p>
            </div>
          </div>
          <div className="setup-actions">
            <button type="button" className="btn-primary-small" onClick={onGoToPlan}>
              <SlidersHorizontal size={16} />
              Configurar mi meta
            </button>
            <button type="button" className="btn-outline-small" onClick={onLoadExample}>
              Probar ejemplo ($1M / $500k)
            </button>
          </div>
        </div>
      )}

      {/* Main Hero Card */}
      {summary.isCycleFinished ? (
        <div className="card hero-card hero-finished">
          <div className="hero-top-row">
            <span className="hero-kicker">CICLO TERMINADO</span>
            <span className="hero-day-pill">
              {formatDateLabel(summary.cycleStartDate, summary.today)} →{' '}
              {formatDateLabel(summary.cycleEndDate, summary.today)}
            </span>
          </div>

          <div className="hero-amount-row">
            <div className="hero-amount">{formatMoney(summary.currentBalance)}</div>
            <div className={`hero-overspent-tag ${goalMet ? 'tag-achieved' : 'tag-missed'}`}>
              {goalMet ? 'Meta cumplida' : `Faltaron ${formatMoney(goalGap)}`}
            </div>
          </div>

          <div className="hero-guidance">
            <p className="guidance-line">
              {goalMet ? <PartyPopper size={16} /> : <AlertCircle size={16} />}
              <span>
                Terminaste el ciclo con <strong>{formatMoney(summary.currentBalance)}</strong>. Tu
                meta era conservar <strong>{formatMoney(summary.savingsGoal)}</strong>.
              </span>
            </p>
          </div>

          <button type="button" className="primary-submit-btn btn-income" onClick={onStartNewCycle}>
            <RefreshCw size={18} />
            Empezar nuevo ciclo
          </button>
          <div className="finished-hint">
            Arrancamos un ciclo nuevo con la plata que te quedó. Tus movimientos quedan guardados
            como historial.
          </div>
        </div>
      ) : (
      <div className={`card hero-card ${heroStatusClass}`}>
        <div className="hero-mode-row">
          <span
            className={`mode-option-label ${
              summary.overspendMode === 'adjustDaily' ? 'is-active' : ''
            }`}
          >
            Bajar tope
          </span>
          <OverspendModeSwitch
            mode={summary.overspendMode}
            onChange={onUpdateOverspendMode}
          />
          <span
            className={`mode-option-label ${
              summary.overspendMode === 'keepDaily' ? 'is-active' : ''
            }`}
          >
            Bloquear si me paso
          </span>
        </div>

        <div className="hero-top-row">
          <span className="hero-kicker">
            {isBlockedToday
              ? 'BLOQUEADO HASTA RECUPERAR'
              : isNegativeToday
                ? 'TE PASASTE HOY'
                : 'HOY PODÉS GASTAR MÁXIMO'}
          </span>
          <span className="hero-day-pill">
            Día {summary.daysElapsed} de {summary.totalDays}
          </span>
        </div>

        <div className="hero-amount-row">
          <div className="hero-amount">
            {isBlockedToday ? '$0' : formatMoney(summary.availableToday)}
          </div>
        </div>

        {/* Reserved spot right under the amount: the legend changes/disappears when
            toggling the mode, so its space stays fixed and nothing jumps */}
        <div className="hero-legend-slot" aria-live="polite">
          {showFutureCapDrop && (
            <p className="hero-cap-drop">
              Tope diario de los días que quedan:{' '}
              <strong>{formatMoney(summary.futureDailyAllowance)}</strong> · bajó{' '}
              <strong>{formatMoney(futureCapDrop)}</strong> por el exceso de hoy.
            </p>
          )}

          {isBlockedToday && (
            <p className="hero-block-note">
              {summary.blockedDays > summary.daysRemaining ? (
                <>No se recupera antes de fin de ciclo. No gastes más hasta que termine.</>
              ) : (
                <>
                  Necesitás <strong>{summary.blockedDays}</strong>{' '}
                  {summary.blockedDays === 1 ? 'día' : 'días'} sin gastar para volver al
                  tope de <strong>{formatMoney(summary.futureDailyAllowance)}/día</strong>.
                </>
              )}
            </p>
          )}

          {summary.spendableTotal > 0 &&
            (summary.overspendMode === 'keepDaily' ? (
              isRecoveringToday ? (
                <div className="hero-rate-note is-negative">
                  <span>
                    Recuperando el exceso: hoy{' '}
                    <strong>{formatMoney(summary.dailyBaseAllowance)}</strong> · promedio
                    restante {formatMoney(remainingDailyAverage)}/día.
                  </span>
                </div>
              ) : (
                !isBlockedToday &&
                summary.carryOverFromPreviousDays >= 500 && (
                  <div className="hero-rate-note is-positive">
                    <span>
                      Incluye{' '}
                      <strong>
                        {formatMoney(summary.carryOverFromPreviousDays)}
                      </strong>{' '}
                      acumulados de días sin gastar.
                    </span>
                  </div>
                )
              )
            ) : (
              summary.dailyBaseAllowance > 0 &&
              summary.availableToday >= 0 &&
              Math.abs(summary.carryOverFromPreviousDays) >= 500 && (
                <div
                  className={`hero-rate-note ${
                    summary.carryOverFromPreviousDays < 0
                      ? 'is-negative'
                      : 'is-positive'
                  }`}
                >
                  <span>
                    {summary.carryOverFromPreviousDays < 0
                      ? 'Déficit acumulado: '
                      : 'Ahorro acumulado: '}
                    <strong>
                      {formatMoney(Math.abs(summary.carryOverFromPreviousDays))}
                    </strong>{' '}
                    · {daysLeftInclusive} {daysLeftInclusive === 1 ? 'día' : 'días'}
                  </span>
                  <span>
                    Tope diario{' '}
                    {summary.carryOverFromPreviousDays < 0 ? 'baja' : 'sube'}{' '}
                    <strong>
                      {formatMoney(Math.abs(dailyRateAdjustment))}/día
                    </strong>{' '}
                    (promedio del ciclo {formatMoney(originalDailyAllowance)})
                  </span>
                </div>
              )
            ))}
        </div>

        {summary.spendableRemaining > 0 && (
          <p className="hero-remaining-line">
            Te quedan <strong>{formatMoney(summary.spendableRemaining)}</strong> en{' '}
            {daysLeftInclusive} {daysLeftInclusive === 1 ? 'día' : 'días'} (incluye hoy)
            <button type="button" className="stat-edit-link" onClick={onGoToPlan}>
              Ajustar
            </button>
          </p>
        )}

        {summary.todayIncome > 0 && summary.spendableTotal > 0 && (
          <div className="hero-income-note">
            <span>
              Ingreso de hoy: <strong>+{formatMoney(summary.todayIncome)}</strong>
              {summary.daysRemaining === 0 ? (
                <> · queda como saldo del ciclo.</>
              ) : incomeSurplusToday > 0 ? (
                <>
                  {' '}·{' '}
                  {incomeUsedToday > 0
                    ? `cubre ${formatMoney(incomeUsedToday)} de hoy y `
                    : ''}
                  suma <strong>+{formatMoney(incomePerFutureDay)}/día</strong> en los{' '}
                  {summary.daysRemaining} días restantes.
                </>
              ) : (
                <>
                  {' '}·{' '}
                  {summary.todayIncome >= summary.todayExpenses
                    ? 'cubre el gasto de hoy.'
                    : 'cubre parte del gasto de hoy.'}
                </>
              )}
            </span>
          </div>
        )}

        {summary.spendableTotal <= 0 && summary.totalCapital > 0 ? (
          <div className="hero-guidance">
            <p className="guidance-line">
              <AlertCircle size={16} />
              <span>
                Tu plata ({formatMoney(summary.totalCapital)}) todavía no supera tu meta de ahorro (
                {formatMoney(summary.savingsGoal)}). Necesitás{' '}
                <strong>{formatMoney(Math.abs(summary.spendableTotal))}</strong> más para tener
                margen de gasto.
              </span>
            </p>
          </div>
        ) : summary.spendableRemaining <= 0 && summary.totalCapital > 0 ? (
          <div className="hero-guidance">
            <p className="guidance-line">
              <AlertCircle size={16} />
              <span>
                No te queda presupuesto para el resto del ciclo.
                {summary.goalShortfall > 0
                  ? ` Te pasaste por ${formatMoney(summary.goalShortfall)} de tu meta de ahorro.`
                  : ''}
              </span>
            </p>
          </div>
        ) : summary.daysRemaining === 0 ? (
          <div className="hero-guidance">
            <p className="guidance-line">
              <Info size={16} />
              <span>
                Último día del ciclo. Terminás con{' '}
                <strong>{formatMoney(summary.currentBalance)}</strong>.
              </span>
            </p>
          </div>
        ) : summary.dailyBaseAllowance <= 0 && summary.totalCapital === 0 ? (
          <div className="hero-guidance">
            <p className="guidance-line">
              <span>Anotá un pago o configurá tu plata inicial para calcular tu tope diario.</span>
            </p>
          </div>
        ) : null}
      </div>
      )}

      {/* Weekly allowance */}
      {!summary.isCycleFinished &&
        summary.spendableTotal > 0 &&
        summary.spendableRemaining > 0 &&
        summary.weekDaysRemaining > 1 && (
        <div className="card week-card">
          <div className="card-header-row week-header">
            <div className="title-with-icon">
              <CalendarDays size={18} className="icon-green" />
              <h3 className="section-title">Tu semana</h3>
            </div>
            <span className="week-window-pill">
              Hasta el {formatDateLabel(summary.weekEndDate, summary.today)}
            </span>
          </div>

          <div className="week-main-row">
            <div className="week-main">
              <span className="week-main-label">Podés gastar hasta</span>
              <span className="week-main-value">
                {formatMoney(summary.availableThisWeek)}
              </span>
            </div>
          </div>
          <div className="week-hint">
            {summary.weekDaysRemaining} días × {formatMoney(remainingDailyAverage)}/día ·
            promedio de los días que quedan
          </div>
        </div>
      )}

      {/* Big Thumb Action Buttons */}
      <div className="quick-action-row">
        <button
          type="button"
          className="action-tile action-expense"
          onClick={() => onOpenSheet('expense')}
        >
          <MinusCircle size={24} />
          <div className="action-tile-text">
            <span className="action-tile-title">Anotar Gasto</span>
            <span className="action-tile-sub">Hormiga, común o grande</span>
          </div>
        </button>

        <button
          type="button"
          className="action-tile action-income"
          onClick={() => onOpenSheet('income')}
        >
          <PlusCircle size={24} />
          <div className="action-tile-text">
            <span className="action-tile-title">Anotar Pago</span>
            <span className="action-tile-sub">Ingreso y su origen</span>
          </div>
        </button>
      </div>

      {/* Wallet & Savings Goal Card */}
      <div className="card wallet-card">
        <div className="card-header-row">
          <h3 className="section-title">Tu plata y tu meta</h3>
          <button type="button" className="link-btn" onClick={onGoToPlan}>
            Editar meta
          </button>
        </div>

        <div className="summary-two-cols">
          <div className="summary-box">
            <div className="summary-box-label">
              <Wallet size={15} /> Plata actual
            </div>
            <div className="summary-box-value">{formatMoney(summary.currentBalance)}</div>
            {summary.totalIncome > 0 && (
              <div className="summary-box-hint text-income">
                +{formatMoney(summary.totalIncome)} en pagos
              </div>
            )}
          </div>

          <div className="summary-box">
            <div className="summary-box-label">
              <PiggyBank size={15} /> Meta de ahorro
            </div>
            <div className="summary-box-value">{formatMoney(summary.savingsGoal)}</div>
          </div>
        </div>

        <div className="progress-block">
          <div className="progress-label-row">
            <span>Presupuesto gastable usado</span>
            <span>
              {formatMoney(summary.totalExpenses)} / {formatMoney(Math.max(0, summary.spendableTotal))}
            </span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${
                spendableUsedRatio >= 100
                  ? 'fill-danger'
                  : spendableUsedRatio >= 80
                    ? 'fill-warn'
                    : 'fill-ok'
              }`}
              style={{ width: `${Math.min(100, spendableUsedRatio)}%` }}
            />
          </div>
          {summary.hormigaExpenses > 0 && (
            <div className="hormiga-callout">
              Gastos hormiga acumulados: <strong>{formatMoney(summary.hormigaExpenses)}</strong>
            </div>
          )}
        </div>
      </div>

      {!showOnboardingCard && (
        <>
          <div className="card glass-panel rings-card">
            <div className="card-header-row">
              <div className="title-with-icon">
                <Activity size={18} className="icon-green" />
                <h3 className="section-title">Tu ciclo en números</h3>
              </div>
              <span className="muted-count">Día {summary.daysElapsed}</span>
            </div>

            <div className="ring-grid">
              {[
                {
                  key: 'days',
                  label: 'Día',
                  display: `${Math.round(daysProgressPct)}%`,
                  pct: daysProgressPct,
                  tone: 'cyan',
                },
                {
                  key: 'spent',
                  label: 'Gastado',
                  display: `${Math.round(spendableUsedRatio)}%`,
                  pct: spendableUsedRatio,
                  tone:
                    spendableUsedRatio >= 100
                      ? 'red'
                      : spendableUsedRatio >= 80
                        ? 'amber'
                        : 'green',
                },
                {
                  key: 'goal',
                  label: 'Meta',
                  display: `${Math.round(goalProgressPct)}%`,
                  pct: goalProgressPct,
                  tone: 'violet',
                },
              ].map((ring) => {
                const radius = 42;
                const circumference = 2 * Math.PI * radius;
                const dashOffset = circumference * (1 - ring.pct / 100);
                return (
                  <div className="ring-item" key={ring.key}>
                    <div
                      className={`ring-gauge tone-${ring.tone}`}
                      role="img"
                      aria-label={`${ring.label}: ${Math.round(ring.pct)}%`}
                    >
                      <svg viewBox="0 0 100 100" aria-hidden="true">
                        <circle className="ring-track" cx="50" cy="50" r={radius} />
                        <circle
                          className="ring-progress"
                          cx="50"
                          cy="50"
                          r={radius}
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                        />
                      </svg>
                      <span className="ring-value">{ring.display}</span>
                    </div>
                    <span className="ring-label">{ring.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="ring-legend">
              <span><i className="legend-dot cyan" /> Avance del ciclo</span>
              <span><i className="legend-dot green" /> Presupuesto usado</span>
              <span><i className="legend-dot violet" /> Meta de ahorro</span>
            </div>
          </div>

          <div className="card glass-panel dist-card">
            <div className="card-header-row">
              <div className="title-with-icon">
                <PieChart size={18} className="icon-green" />
                <h3 className="section-title">Composición de gastos</h3>
              </div>
              <span className="muted-count">{formatMoney(summary.totalExpenses)}</span>
            </div>

            <div className="dist-list">
              {expenseBreakdown.map((row) => (
                <div className="dist-row" key={row.key}>
                  <div className="dist-row-head">
                    <span className={`dist-name tone-${row.key}`}>{row.label}</span>
                    <span className="dist-amount">
                      {formatMoney(row.value)}
                      <em>{Math.round(row.pct)}%</em>
                    </span>
                  </div>
                  <div className="dist-track">
                    <div
                      className={`dist-fill tone-${row.key}`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {summary.totalExpenses === 0 && (
              <p className="card-subtitle dist-empty">
                Todavía no hay gastos este ciclo. Cuando anotes, acá ves cómo se reparte.
              </p>
            )}
          </div>
        </>
      )}

      {/* Today's / Recent Movements */}
      <div className="card">
        <div className="card-header-row">
          <h3 className="section-title">
            {todayMovements.length > 0 ? 'Movimientos de hoy' : 'Últimos movimientos'}
          </h3>
          <span className="muted-count">{recentMovements.length}</span>
        </div>

        {recentMovements.length === 0 ? (
          <div className="empty-state">
            Todavía no anotaste gastos ni pagos. Tocá uno de los botones de arriba para empezar.
          </div>
        ) : (
          <div className="movement-list">
            {recentMovements.map((m) => (
              <MovementRow
                key={m.id}
                movement={m}
                today={summary.today}
                showDate={todayMovements.length === 0}
                onDelete={onDeleteMovement}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
