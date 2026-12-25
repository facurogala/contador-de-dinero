import type {
  BudgetConfig,
  BudgetSummary,
  ExpenseKind,
  Movement,
  PurchaseSimulation,
} from '../types/finance';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a UTC midnight timestamp to avoid DST shifts.
 */
function parseUtcDayMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Adds a number of calendar days to a YYYY-MM-DD date string.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const utcMs = parseUtcDayMs(dateStr) + days * MS_PER_DAY;
  const date = new Date(utcMs);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Whole calendar days from `fromDateStr` to `toDateStr`.
 */
export function diffDays(fromDateStr: string, toDateStr: string): number {
  return Math.round((parseUtcDayMs(toDateStr) - parseUtcDayMs(fromDateStr)) / MS_PER_DAY);
}

/**
 * 1-based day number of `today` inside a cycle that started on `startDate`.
 * It is not clamped, so a finished cycle keeps counting.
 */
export function getCycleDayIndex(
  startDate: string,
  today: string = getLocalDateString()
): number {
  return Math.max(1, diffDays(startDate, today) + 1);
}

/**
 * Days left in the cycle including today. Minimum 1 so the UI always has a valid value.
 */
export function getRemainingDaysInclusive(
  startDate: string,
  totalDays: number,
  today: string = getLocalDateString()
): number {
  return Math.max(1, Math.floor(totalDays) - getCycleDayIndex(startDate, today) + 1);
}

/**
 * Converts "days remaining including today" into the total cycle length needed.
 */
export function getCycleDaysFromRemaining(
  startDate: string,
  remainingDays: number,
  today: string = getLocalDateString()
): number {
  const remaining = Math.max(1, Math.floor(remainingDays));
  const total = getCycleDayIndex(startDate, today) - 1 + remaining;
  return Math.max(1, Math.min(365, total));
}

/**
 * Remaining days from `fromDateStr` until the end of its calendar month, inclusive.
 */
export function getDaysUntilEndOfMonth(fromDateStr: string): number {
  const [y, m, d] = fromDateStr.split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Math.max(1, lastDayOfMonth - d + 1);
}

/**
 * Formats an integer/number as Argentine-style currency without noisy decimals when whole.
 */
export function formatMoney(amount: number, symbol = '$'): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('es-AR');
  return rounded < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

/**
 * Formats a digits-only amount for an input, adding dot thousands separators
 * while typing (e.g. "1000000" -> "1.000.000").
 */
export function formatAmountInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 12);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Reads an amount typed with or without dot separators (e.g. "1.000.000" -> 1000000).
 */
export function parseAmountInput(value: string): number {
  const digits = value.replace(/\D/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

/**
 * Parses quick shorthand amounts: "40k" -> 40000, "1.5k" -> 1500, "1m" -> 1000000,
 * "40.000" -> 40000.
 */
export function parseAmountExpression(value: string): number {
  const clean = value.trim().toLowerCase().replace(/\s+/g, '');
  if (!clean) return 0;

  const match = clean.match(/^([\d.,]+)([km])?$/);
  if (!match) return 0;

  const numberPart = match[1];
  const suffix = match[2];

  if (suffix) {
    const parsed = Number.parseFloat(numberPart.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.round(parsed * (suffix === 'k' ? 1_000 : 1_000_000));
  }

  const digits = numberPart.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) || 0 : 0;
}

/**
 * Classifies an expense by amount using the user's thresholds:
 * up to smallMax -> hormiga, from largeMin -> grande, in between -> normal.
 */
export function classifyExpense(
  amount: number,
  smallMax: number,
  largeMin: number
): ExpenseKind {
  if (amount <= 0) return 'normal';
  const small = Math.max(0, smallMax);
  const large = Math.max(small, largeMin);
  if (amount <= small) return 'hormiga';
  if (amount >= large) return 'grande';
  return 'normal';
}

/**
 * Formats a YYYY-MM-DD date string for display in Spanish (e.g. "Hoy", "Ayer", "12 dic").
 */
export function formatDateLabel(dateStr: string, todayStr: string): string {
  const delta = diffDays(dateStr, todayStr);
  if (delta === 0) return 'Hoy';
  if (delta === 1) return 'Ayer';
  if (delta === -1) return 'Mañana';
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const currentYear = Number(todayStr.slice(0, 4));
  const monthName = months[(m - 1) % 12] ?? '';
  return y === currentYear ? `${d} ${monthName}` : `${d} ${monthName} ${y}`;
}

/**
 * Calculates the full budget summary using a prorated daily allowance:
 * the money left is divided by the days left in the cycle.
 */
export function calculateBudgetSummary(
  config: BudgetConfig,
  movements: Movement[],
  today: string = getLocalDateString()
): BudgetSummary {
  const totalDays = Math.max(1, Math.floor(config.cycleDays));
  // A cycle cannot start in the future: if the configured start date is ahead
  // of today, treat today as day 1 so today's movements are counted.
  const cycleStartDate = config.cycleStartDate > today ? today : config.cycleStartDate;
  const cycleEndDate = addDaysToDateString(cycleStartDate, totalDays - 1);

  const rawDayIndex = diffDays(cycleStartDate, today) + 1;
  const isCycleFinished = rawDayIndex > totalDays;
  const daysElapsed = Math.min(totalDays, Math.max(1, rawDayIndex));
  const daysRemaining = Math.max(0, totalDays - daysElapsed);

  let totalIncome = 0;
  let totalExpenses = 0;
  let hormigaExpenses = 0;
  let grandeExpenses = 0;
  let normalExpenses = 0;
  let todayIncome = 0;
  let todayExpenses = 0;

  for (const m of movements) {
    // Only movements from cycleStartDate onward belong to the active cycle
    if (m.date < cycleStartDate) continue;

    if (m.type === 'income') {
      totalIncome += m.amount;
      if (m.date === today) todayIncome += m.amount;
    } else {
      totalExpenses += m.amount;
      if (m.date === today) todayExpenses += m.amount;
      if (m.expenseKind === 'hormiga') {
        hormigaExpenses += m.amount;
      } else if (m.expenseKind === 'grande') {
        grandeExpenses += m.amount;
      } else {
        normalExpenses += m.amount;
      }
    }
  }

  const totalCapital = config.initialBalance + totalIncome;
  const currentBalance = totalCapital - totalExpenses;
  const spendableTotal = totalCapital - config.savingsGoal;
  const spendableRemaining = spendableTotal - totalExpenses;

  const expensesBeforeToday = totalExpenses - todayExpenses;
  const remainingDaysIncludingToday = Math.max(1, totalDays - daysElapsed + 1);
  const overspendMode = config.overspendMode ?? 'adjustDaily';
  // All the money left (income included, savings goal excluded) is spread over the
  // days left, today included. Income received today therefore adds only today's
  // share of it; the rest is spread over the days after today.
  const baseDailyAllowance = totalDays > 0 ? spendableTotal / totalDays : 0;
  const proratedBeforeRecovery = Math.max(
    0,
    (spendableTotal - expensesBeforeToday) / remainingDaysIncludingToday
  );
  // Same-day income refunds today's spending up to today's cap: what was spent inside
  // the cap comes back so the day is "refilled". Spending beyond the cap is not given
  // back by the day itself.
  const todayRecovery = Math.min(todayIncome, todayExpenses, proratedBeforeRecovery);
  // The refunded part is no longer spent, so it is not spread over the days again:
  // only the money still left after the refund is prorated.
  const budgetLeftForCycle = spendableTotal - expensesBeforeToday - todayRecovery;
  const proratedDailyAllowance =
    budgetLeftForCycle > 0 ? budgetLeftForCycle / remainingDaysIncludingToday : 0;

  // How far ahead/behind the flat daily plan the user is, for guidance messages.
  const carryOverFromPreviousDays =
    (daysElapsed - 1) * baseDailyAllowance - expensesBeforeToday;

  const weekDaysRemaining = Math.max(
    1,
    Math.min(DAYS_PER_WEEK, daysRemaining + 1)
  );
  const weekEndDate = addDaysToDateString(today, weekDaysRemaining - 1);

  let dailyBaseAllowance: number;
  let todayStartingAllowance: number;
  let availableToday: number;
  let isBlocked: boolean;
  let blockedDays: number;
  let tomorrowAllowanceIfZeroToday: number;
  let futureDailyAllowance: number;
  let availableThisWeek: number;
  let projectedSavings: number;

  if (overspendMode === 'keepDaily') {
    // Block mode: the money left is spread evenly over the days left (same cap as
    // adjust mode, so unspent days are not piled onto today). Spending above that
    // cap blocks spending until days without spending cover the excess.
    dailyBaseAllowance = Math.max(0, proratedDailyAllowance);
    todayStartingAllowance = dailyBaseAllowance;
    const rawAvailableToday = dailyBaseAllowance - todayExpenses + todayRecovery;
    // Never offer more than the money left before touching the savings goal.
    availableToday = Math.max(
      0,
      Math.min(rawAvailableToday, spendableRemaining)
    );
    isBlocked = rawAvailableToday < 0;
    blockedDays = isBlocked
      ? dailyBaseAllowance > 0
        ? Math.ceil(Math.abs(rawAvailableToday) / dailyBaseAllowance)
        : daysRemaining + 1
      : 0;
    tomorrowAllowanceIfZeroToday = Math.max(
      0,
      rawAvailableToday + dailyBaseAllowance
    );
    futureDailyAllowance =
      daysRemaining > 0
        ? Math.max(0, (spendableRemaining - availableToday) / daysRemaining)
        : 0;
    // Blocking protects the savings goal: you simply stop spending.
    projectedSavings =
      spendableRemaining >= 0 ? config.savingsGoal : currentBalance;
  } else {
    // Adjust mode: spread the excess and lower the cap of the remaining days.
    dailyBaseAllowance = proratedDailyAllowance;
    todayStartingAllowance = dailyBaseAllowance;
    availableToday = dailyBaseAllowance - todayExpenses + todayRecovery;
    const todayWindowAllowance = Math.max(0, availableToday);
    isBlocked = false;
    blockedDays = 0;
    tomorrowAllowanceIfZeroToday =
      daysRemaining > 0 ? spendableRemaining / daysRemaining : availableToday;
    futureDailyAllowance =
      daysRemaining > 0
        ? Math.max(0, (spendableRemaining - todayWindowAllowance) / daysRemaining)
        : 0;
    const plannedFutureSpending =
      todayWindowAllowance + daysRemaining * futureDailyAllowance;
    projectedSavings = currentBalance - plannedFutureSpending;
  }

  // The weekly cap is the same in both modes: the money left spread evenly
  // over the days left, times the days covered by the weekly window.
  const weeklyShare =
    Math.max(0, spendableRemaining) / remainingDaysIncludingToday;
  availableThisWeek = Math.min(
    Math.max(0, spendableRemaining),
    weeklyShare * weekDaysRemaining
  );

  const projectedSavingsShortfall = Math.max(
    0,
    config.savingsGoal - projectedSavings
  );

  const goalShortfall = spendableRemaining < 0 ? Math.abs(spendableRemaining) : 0;

  return {
    today,
    cycleStartDate,
    cycleEndDate,
    totalDays,
    daysElapsed,
    daysRemaining,
    isCycleFinished,
    overspendMode,
    initialBalance: config.initialBalance,
    savingsGoal: config.savingsGoal,
    totalIncome,
    totalExpenses,
    hormigaExpenses,
    grandeExpenses,
    normalExpenses,
    todayIncome,
    todayExpenses,
    currentBalance,
    totalCapital,
    spendableTotal,
    spendableRemaining,
    baseDailyAllowance,
    dailyBaseAllowance,
    carryOverFromPreviousDays,
    todayStartingAllowance,
    availableToday,
    tomorrowAllowanceIfZeroToday,
    futureDailyAllowance,
    isBlocked,
    blockedDays,
    weekDaysRemaining,
    weekEndDate,
    availableThisWeek,
    projectedSavings,
    projectedSavingsShortfall,
    goalShortfall,
  };
}

/**
 * Builds the configuration for a new cycle that starts today, preserving the money
 * the user actually has. Today's movements are counted again in the new cycle, so
 * they are added back to the starting balance to avoid counting them twice.
 */
export function buildNextCycleConfig(
  config: BudgetConfig,
  summary: BudgetSummary,
  today: string = getLocalDateString()
): BudgetConfig {
  const balanceAtStartOfToday =
    summary.currentBalance + summary.todayExpenses - summary.todayIncome;

  return {
    ...config,
    initialBalance: Math.max(0, Math.round(balanceAtStartOfToday)),
    cycleStartDate: today,
    cycleDays: getDaysUntilEndOfMonth(today),
  };
}

/**
 * Simulates what happens to today's limit and tomorrow's allowance if the user makes a purchase now.
 */
export function simulatePurchase(
  summary: BudgetSummary,
  hypotheticalAmount: number
): PurchaseSimulation {
  const amount = Math.max(0, hypotheticalAmount);
  const newAvailableToday = summary.availableToday - amount;
  const newSpendableRemaining = summary.spendableRemaining - amount;
  const tomorrowAllowanceIfZeroToday =
    summary.overspendMode === 'keepDaily'
      ? summary.tomorrowAllowanceIfZeroToday
      : summary.daysRemaining > 0
        ? newSpendableRemaining / summary.daysRemaining
        : newAvailableToday;
  const exceedsEntireCycleBudget = newSpendableRemaining < 0;
  const cycleShortfall = exceedsEntireCycleBudget ? Math.abs(newSpendableRemaining) : 0;

  return {
    amount,
    newAvailableToday,
    tomorrowAllowanceIfZeroToday,
    fitsToday: newAvailableToday >= 0,
    exceedsEntireCycleBudget,
    cycleShortfall,
  };
}
