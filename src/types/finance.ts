export type MovementType = 'income' | 'expense';

export type ExpenseKind = 'normal' | 'hormiga' | 'grande';

export interface Movement {
  id: string;
  type: MovementType;
  amount: number;
  /** Local date formatted as YYYY-MM-DD */
  date: string;
  createdAt: number;
  /** Payment origin (e.g. Sueldo, Cliente) or expense category (e.g. Café, Súper) */
  sourceOrCategory: string;
  note?: string;
  expenseKind?: ExpenseKind;
}

export interface IncomeCategory {
  id: string;
  name: string;
  /** Optional fixed price for this income concept (e.g. Asesoría = 72.000) */
  amount?: number;
}

export type OverspendMode = 'adjustDaily' | 'keepDaily';

export interface BudgetConfig {
  /** Starting money for the cycle (e.g. 1_000_000) */
  initialBalance: number;
  /** Target amount to save by the end of the cycle (e.g. 500_000) */
  savingsGoal: number;
  /** Cycle start date in YYYY-MM-DD */
  cycleStartDate: string;
  /** Total days in the cycle (e.g. 20, 30) */
  cycleDays: number;
  /** Currency prefix */
  currencySymbol: string;
  /** What happens to the daily cap when the user overspends */
  overspendMode: OverspendMode;
  /** Expenses up to this amount are classified as hormiga (small) */
  smallExpenseMax: number;
  /** Expenses from this amount are classified as grande (large) */
  largeExpenseMin: number;
}

export interface BudgetSummary {
  today: string;
  cycleStartDate: string;
  cycleEndDate: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  isCycleFinished: boolean;
  overspendMode: OverspendMode;

  initialBalance: number;
  savingsGoal: number;
  totalIncome: number;
  totalExpenses: number;
  hormigaExpenses: number;
  grandeExpenses: number;
  normalExpenses: number;
  todayIncome: number;
  todayExpenses: number;

  /** Current money actually held: initialBalance + totalIncome - totalExpenses */
  currentBalance: number;
  /** Total capital available in cycle: initialBalance + totalIncome */
  totalCapital: number;
  /** Total money available to spend across the cycle without touching savingsGoal */
  spendableTotal: number;
  /** Remaining spendable money before touching savingsGoal */
  spendableRemaining: number;
  /** Flat daily allowance before today's income and past deviations (the original plan) */
  baseDailyAllowance: number;
  /** Today's prorated limit: money left before today / days left including today */
  dailyBaseAllowance: number;
  /** Difference vs. a flat daily average (positive = spending less than average) */
  carryOverFromPreviousDays: number;
  /** Allowance at the start of today (today's prorated limit) */
  todayStartingAllowance: number;
  /** Remaining allowance for today (todayStartingAllowance - todayExpenses) */
  availableToday: number;
  /** What tomorrow's allowance will be if $0 is spent for the rest of today */
  tomorrowAllowanceIfZeroToday: number;
  /** Daily cap planned for the days after today */
  futureDailyAllowance: number;
  /** Block mode: true while spending is paused until the deficit is recovered */
  isBlocked: boolean;
  /** Block mode: full days without spending needed to unblock */
  blockedDays: number;
  /** Days covered by the weekly window (7, or fewer when the cycle ends sooner) */
  weekDaysRemaining: number;
  /** Last date of the weekly window (YYYY-MM-DD) */
  weekEndDate: string;
  /** Remaining allowance for the weekly window, including today */
  availableThisWeek: number;
  /** Final balance if the current daily plan is followed until the end of the cycle */
  projectedSavings: number;
  /** How far below the savings goal that projection is (0 if on track) */
  projectedSavingsShortfall: number;
  /** Shortfall if spendableTotal <= 0 or overspent beyond total cycle spendable budget */
  goalShortfall: number;
}

export interface PurchaseSimulation {
  amount: number;
  newAvailableToday: number;
  tomorrowAllowanceIfZeroToday: number;
  fitsToday: boolean;
  exceedsEntireCycleBudget: boolean;
  cycleShortfall: number;
}
