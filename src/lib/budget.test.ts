import { describe, expect, it } from 'vitest';
import {
  addDaysToDateString,
  buildNextCycleConfig,
  calculateBudgetSummary,
  classifyExpense,
  formatAmountInput,
  getCycleDayIndex,
  getCycleDaysFromRemaining,
  getDaysUntilEndOfMonth,
  getRemainingDaysInclusive,
  parseAmountExpression,
  parseAmountInput,
  simulatePurchase,
} from './budget';
import type { BudgetConfig, Movement } from '../types/finance';

const baseConfig: BudgetConfig = {
  initialBalance: 1_000_000,
  savingsGoal: 500_000,
  cycleStartDate: '2026-12-12',
  cycleDays: 20,
  currencySymbol: '$',
  overspendMode: 'adjustDaily',
  smallExpenseMax: 10_000,
  largeExpenseMin: 50_000,
};

describe('calculateBudgetSummary', () => {
  it('computes 25k/day base allowance for 1M capital, 500k savings goal over 20 days', () => {
    const summary = calculateBudgetSummary(baseConfig, [], '2026-12-12');

    expect(summary.spendableTotal).toBe(500_000);
    expect(summary.dailyBaseAllowance).toBe(25_000);
    expect(summary.availableToday).toBe(25_000);
    expect(summary.currentBalance).toBe(1_000_000);
  });

  it('counts today\'s expenses even if the configured start date is in the future', () => {
    const futureStartConfig: BudgetConfig = {
      ...baseConfig,
      cycleStartDate: '2026-12-16',
    };
    const movements: Movement[] = [
      {
        id: 'future-1',
        type: 'expense',
        amount: 35_000,
        date: '2026-12-15',
        createdAt: 1,
        sourceOrCategory: 'Comida',
        expenseKind: 'normal',
      },
    ];

    const summary = calculateBudgetSummary(futureStartConfig, movements, '2026-12-15');
    expect(summary.cycleStartDate).toBe('2026-12-15');
    expect(summary.totalExpenses).toBe(35_000);
    expect(summary.currentBalance).toBe(965_000);
    expect(summary.availableToday).toBe(-10_000);
  });

  it('reduces tomorrow allowance when overspending today (spend 35k -> tomorrow 24.474)', () => {
    const movements: Movement[] = [
      {
        id: '1',
        type: 'expense',
        amount: 35_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Comida',
        expenseKind: 'normal',
      },
    ];

    const day1 = calculateBudgetSummary(baseConfig, movements, '2026-12-12');
    expect(day1.availableToday).toBe(-10_000);
    expect(day1.tomorrowAllowanceIfZeroToday).toBeCloseTo(24_473.6842, 3);

    const day2 = calculateBudgetSummary(baseConfig, movements, '2026-12-13');
    expect(day2.carryOverFromPreviousDays).toBe(-10_000);
    expect(day2.availableToday).toBeCloseTo(24_473.6842, 3);
  });

  it('raises the daily allowance as days pass without spending (25k -> 26.316 -> 27.778)', () => {
    const day2 = calculateBudgetSummary(baseConfig, [], '2026-12-13');
    expect(day2.carryOverFromPreviousDays).toBe(25_000);
    expect(day2.availableToday).toBeCloseTo(26_315.7895, 3);

    const day3 = calculateBudgetSummary(baseConfig, [], '2026-12-14');
    expect(day3.carryOverFromPreviousDays).toBe(50_000);
    expect(day3.availableToday).toBeCloseTo(27_777.7778, 3);
  });

  it('lowers tomorrow allowance after a large purchase', () => {
    const movements: Movement[] = [
      {
        id: 'big-1',
        type: 'expense',
        amount: 125_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Zapatillas',
        expenseKind: 'grande',
      },
    ];

    const day1 = calculateBudgetSummary(baseConfig, movements, '2026-12-12');
    expect(day1.availableToday).toBe(-100_000);
    expect(day1.tomorrowAllowanceIfZeroToday).toBeCloseTo(19_736.8421, 3);
    expect(day1.grandeExpenses).toBe(125_000);
  });

  it('raises today\'s cap and prorates a same-day payment to future days', () => {
    const movements: Movement[] = [
      {
        id: 'inc-1',
        type: 'income',
        amount: 200_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Cliente Freelance',
      },
    ];

    const summary = calculateBudgetSummary(baseConfig, movements, '2026-12-12');
    expect(summary.totalCapital).toBe(1_200_000);
    expect(summary.spendableTotal).toBe(700_000);
    expect(summary.baseDailyAllowance).toBe(35_000);
    expect(summary.dailyBaseAllowance).toBe(35_000);
    expect(summary.availableToday).toBe(35_000);
    expect(summary.tomorrowAllowanceIfZeroToday).toBeCloseTo(36_842.1053, 3);
    expect(summary.availableThisWeek).toBe(245_000);
  });

  it('tracks hormiga expenses separately', () => {
    const movements: Movement[] = [
      {
        id: 'h-1',
        type: 'expense',
        amount: 3_500,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Café',
        expenseKind: 'hormiga',
      },
      {
        id: 'h-2',
        type: 'expense',
        amount: 2_500,
        date: '2026-12-12',
        createdAt: 2,
        sourceOrCategory: 'Kiosco',
        expenseKind: 'hormiga',
      },
    ];

    const summary = calculateBudgetSummary(baseConfig, movements, '2026-12-12');
    expect(summary.hormigaExpenses).toBe(6_000);
    expect(summary.availableToday).toBe(19_000);
  });

  it('computes the weekly limit with the prorated daily allowance', () => {
    const day1 = calculateBudgetSummary(baseConfig, [], '2026-12-12');
    expect(day1.weekDaysRemaining).toBe(7);
    expect(day1.weekEndDate).toBe('2026-12-18');
    expect(day1.availableThisWeek).toBe(175_000);

    const day3 = calculateBudgetSummary(baseConfig, [], '2026-12-14');
    expect(day3.availableThisWeek).toBeCloseTo(194_444.4444, 3);
  });

  it('shortens the weekly window when the cycle ends in less than 7 days', () => {
    const summary = calculateBudgetSummary(baseConfig, [], '2026-12-29');

    expect(summary.daysRemaining).toBe(2);
    expect(summary.weekDaysRemaining).toBe(3);
    expect(summary.weekEndDate).toBe('2026-12-31');
    expect(summary.availableThisWeek).toBe(500_000);
  });
});

describe('adding and removing money', () => {
  const midCycleConfig: BudgetConfig = {
    initialBalance: 1_000_000,
    savingsGoal: 500_000,
    cycleStartDate: '2026-12-04',
    cycleDays: 20,
    currencySymbol: '$',
    overspendMode: 'adjustDaily',
    smallExpenseMax: 10_000,
    largeExpenseMin: 50_000,
  };

  it('raises today\'s cap and future days when income is added mid-cycle', () => {
    const base = calculateBudgetSummary(midCycleConfig, [], '2026-12-13');
    expect(base.baseDailyAllowance).toBe(25_000);
    expect(base.dailyBaseAllowance).toBeCloseTo(45_454.5455, 3);
    expect(base.availableToday).toBeCloseTo(45_454.5455, 3);
    expect(base.availableThisWeek).toBeCloseTo(318_181.8182, 3);

    const withIncome = calculateBudgetSummary(
      midCycleConfig,
      [
        {
          id: 'inc-1',
          type: 'income',
          amount: 200_000,
          date: '2026-12-13',
          createdAt: 1,
          sourceOrCategory: 'Cliente',
        },
      ],
      '2026-12-13'
    );
    expect(withIncome.dailyBaseAllowance).toBeCloseTo(63_636.3636, 3);
    expect(withIncome.availableToday).toBeCloseTo(63_636.3636, 3);
    expect(withIncome.tomorrowAllowanceIfZeroToday).toBe(70_000);
    expect(withIncome.availableThisWeek).toBeCloseTo(445_454.5455, 3);
  });

  it('lowers the weekly limit by the full amount of an expense', () => {
    const withExpense = calculateBudgetSummary(
      midCycleConfig,
      [
        {
          id: 'exp-1',
          type: 'expense',
          amount: 100_000,
          date: '2026-12-13',
          createdAt: 1,
          sourceOrCategory: 'Súper',
          expenseKind: 'normal',
        },
      ],
      '2026-12-13'
    );

    expect(withExpense.dailyBaseAllowance).toBeCloseTo(45_454.5455, 3);
    expect(withExpense.availableToday).toBeCloseTo(-54_545.4545, 3);
    expect(withExpense.availableThisWeek).toBeCloseTo(254_545.4545, 3);
    expect(withExpense.spendableRemaining).toBe(400_000);
  });

  it('keeps daily and weekly math consistent after adding income and spending part of it', () => {
    const summary = calculateBudgetSummary(
      midCycleConfig,
      [
        {
          id: 'inc-1',
          type: 'income',
          amount: 200_000,
          date: '2026-12-13',
          createdAt: 1,
          sourceOrCategory: 'Cliente',
        },
        {
          id: 'exp-1',
          type: 'expense',
          amount: 300_000,
          date: '2026-12-13',
          createdAt: 2,
          sourceOrCategory: 'Notebook',
          expenseKind: 'grande',
        },
      ],
      '2026-12-13'
    );

    // Today's cap 63.6k is refunded by the 200k received (only the part spent inside
    // the cap comes back): 63.6k - 300k + 63.6k = -172.7k. The rest is not refunded.
    expect(summary.availableToday).toBeCloseTo(-178_512.3967, 3);
    expect(summary.tomorrowAllowanceIfZeroToday).toBe(40_000);
    // 400k left over the 10 days after today; today contributes 0 more.
    expect(summary.availableThisWeek).toBeCloseTo(254_545.4545, 3);
  });

  it('fills today\'s cap with same-day income and prorates the rest', () => {
    const config: BudgetConfig = {
      initialBalance: 1_100_000,
      savingsGoal: 500_000,
      cycleStartDate: '2026-12-12',
      cycleDays: 30,
      currencySymbol: '$',
      overspendMode: 'adjustDaily',
      smallExpenseMax: 10_000,
      largeExpenseMin: 50_000,
    };
    const movements: Movement[] = [
      {
        id: 'exp-1',
        type: 'expense',
        amount: 11_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Comida',
        expenseKind: 'normal',
      },
      {
        id: 'inc-1',
        type: 'income',
        amount: 31_000,
        date: '2026-12-12',
        createdAt: 2,
        sourceOrCategory: 'Cliente',
      },
    ];

    const summary = calculateBudgetSummary(config, movements, '2026-12-12');
    expect(summary.baseDailyAllowance).toBeCloseTo(21_033.3333, 3);
    expect(summary.dailyBaseAllowance).toBeCloseTo(20_666.6667, 3);
    // The 11k spent is refunded by the 31k received the same day: the day stays at its share.
    expect(summary.availableToday).toBeCloseTo(20_666.6667, 3);
    // The 20k surplus is spread over the 29 days left.
    expect(summary.availableThisWeek).toBeCloseTo(144_666.6667, 3);
    expect(summary.tomorrowAllowanceIfZeroToday).toBeCloseTo(21_379.3103, 3);
    expect(summary.spendableRemaining).toBe(620_000);

    const withoutIncome = calculateBudgetSummary(config, [movements[0]], '2026-12-12');
    expect(withoutIncome.availableToday).toBe(9_000);
  });

  it('raises today\'s cap as soon as a big payment arrives (real scenario)', () => {
    // Reconstructed from the app: Día 5 de 17, plata 932.630, meta 600.000.
    const config: BudgetConfig = {
      initialBalance: 833_000,
      savingsGoal: 600_000,
      cycleStartDate: '2026-12-15',
      cycleDays: 17,
      currencySymbol: '$',
      overspendMode: 'adjustDaily',
      smallExpenseMax: 10_000,
      largeExpenseMin: 50_000,
    };
    const today = '2026-12-19';
    const movements: Movement[] = [
      { id: 'i1', type: 'income', amount: 155_000, date: '2026-12-16', createdAt: 1, sourceOrCategory: 'Sueldo' },
      { id: 'e1', type: 'expense', amount: 112_200, date: '2026-12-17', createdAt: 2, sourceOrCategory: 'Servicios', expenseKind: 'normal' },
      { id: 'e2', type: 'expense', amount: 15_170, date: '2026-12-18', createdAt: 3, sourceOrCategory: 'Kiosco', expenseKind: 'hormiga' },
      { id: 'i2', type: 'income', amount: 72_000, date: today, createdAt: 4, sourceOrCategory: 'Sueldo' },
    ];

    const before = calculateBudgetSummary(config, movements, today);
    expect(Math.round(before.availableToday)).toBe(25_587);
    expect(Math.round(before.carryOverFromPreviousDays)).toBe(-19_135);

    const after = calculateBudgetSummary(
      config,
      [...movements, { id: 'i3', type: 'income', amount: 600_000, date: today, createdAt: 5, sourceOrCategory: 'Sueldo' }],
      today
    );
    expect(Math.round(after.availableToday)).toBe(71_741);
    expect(Math.round(after.carryOverFromPreviousDays)).toBe(122_042);

    // Removing the payment goes back exactly to the previous state.
    const removed = calculateBudgetSummary(config, movements, today);
    expect(removed.availableToday).toBe(before.availableToday);
    expect(removed.availableThisWeek).toBe(before.availableThisWeek);
  });
});

describe('overspend modes', () => {
  const keepConfig: BudgetConfig = {
    initialBalance: 1_000_000,
    savingsGoal: 500_000,
    cycleStartDate: '2026-12-04',
    cycleDays: 20,
    currencySymbol: '$',
    overspendMode: 'keepDaily',
    smallExpenseMax: 10_000,
    largeExpenseMin: 50_000,
  };

  const bigExpense: Movement = {
    id: 'exp-big',
    type: 'expense',
    amount: 400_000,
    date: '2026-12-13',
    createdAt: 1,
    sourceOrCategory: 'Auto',
    expenseKind: 'grande',
  };

  it('keepDaily blocks spending when the big expense goes above the even daily cap', () => {
    const summary = calculateBudgetSummary(keepConfig, [bigExpense], '2026-12-13');

    expect(summary.baseDailyAllowance).toBe(25_000);
    expect(summary.dailyBaseAllowance).toBeCloseTo(45_454.5455, 3);
    expect(summary.availableToday).toBe(0);
    expect(summary.isBlocked).toBe(true);
    expect(summary.blockedDays).toBe(8);
    expect(summary.tomorrowAllowanceIfZeroToday).toBe(0);
    expect(summary.futureDailyAllowance).toBe(10_000);
    expect(summary.availableThisWeek).toBeCloseTo(63_636.3636, 3);
    expect(summary.spendableRemaining).toBe(100_000);
    expect(summary.projectedSavings).toBe(500_000);
    expect(summary.projectedSavingsShortfall).toBe(0);
  });

  it('keepDaily blocks a spend above the even cap instead of borrowing savings from other days', () => {
    const expense: Movement = {
      ...bigExpense,
      id: 'exp-small',
      amount: 100_000,
    };
    const summary = calculateBudgetSummary(keepConfig, [expense], '2026-12-13');

    expect(summary.dailyBaseAllowance).toBeCloseTo(45_454.5455, 3);
    expect(summary.availableToday).toBe(0);
    expect(summary.isBlocked).toBe(true);
    expect(summary.blockedDays).toBe(2);
    expect(summary.tomorrowAllowanceIfZeroToday).toBe(0);
    expect(summary.availableThisWeek).toBeCloseTo(254_545.4545, 3);
    expect(summary.projectedSavings).toBe(500_000);
    expect(summary.projectedSavingsShortfall).toBe(0);
  });

  it('keepDaily spreads what is left evenly and does not block while under the cap', () => {
    const movements: Movement[] = [
      {
        id: 'd1',
        type: 'expense',
        amount: 10_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Comida',
        expenseKind: 'normal',
      },
      {
        id: 'd2',
        type: 'expense',
        amount: 98_600,
        date: '2026-12-13',
        createdAt: 2,
        sourceOrCategory: 'Súper',
        expenseKind: 'normal',
      },
    ];
    const day3Config: BudgetConfig = {
      ...keepConfig,
      cycleStartDate: '2026-12-12',
    };
    const summary = calculateBudgetSummary(day3Config, movements, '2026-12-14');

    // 391.400 left spread over the 18 days including today.
    expect(summary.isBlocked).toBe(false);
    expect(summary.blockedDays).toBe(0);
    expect(summary.dailyBaseAllowance).toBeCloseTo(21_744.4444, 3);
    expect(summary.availableToday).toBeCloseTo(21_744.4444, 3);
    expect(summary.tomorrowAllowanceIfZeroToday).toBeCloseTo(43_488.8889, 3);
    expect(summary.futureDailyAllowance).toBeCloseTo(21_744.4444, 3);
    expect(summary.projectedSavings).toBe(500_000);
  });

  it('adjustDaily drops the remaining cap instead of touching the savings projection', () => {
    const adjustConfig: BudgetConfig = {
      ...keepConfig,
      overspendMode: 'adjustDaily',
    };
    const summary = calculateBudgetSummary(adjustConfig, [bigExpense], '2026-12-13');

    expect(summary.dailyBaseAllowance).toBeCloseTo(45_454.5455, 3);
    expect(summary.availableToday).toBeCloseTo(-354_545.4545, 3);
    expect(summary.tomorrowAllowanceIfZeroToday).toBeCloseTo(10_000, 3);
    expect(summary.futureDailyAllowance).toBeCloseTo(10_000, 3);
    expect(summary.availableThisWeek).toBeCloseTo(63_636.3636, 3);
    expect(summary.projectedSavings).toBe(500_000);
    expect(summary.projectedSavingsShortfall).toBe(0);
  });

  it('keepDaily blocks when today\'s spending exceeds the kept plan even with a payment', () => {
    const config: BudgetConfig = {
      initialBalance: 0,
      savingsGoal: 500_000,
      cycleStartDate: '2026-12-04',
      cycleDays: 20,
      currencySymbol: '$',
      overspendMode: 'keepDaily',
      smallExpenseMax: 10_000,
      largeExpenseMin: 50_000,
    };
    const movements: Movement[] = [
      { id: 'inc', type: 'income', amount: 1_000_000, date: '2026-12-13', createdAt: 1, sourceOrCategory: 'Cliente' },
      { id: 'exp', type: 'expense', amount: 400_000, date: '2026-12-13', createdAt: 2, sourceOrCategory: 'Auto', expenseKind: 'grande' },
    ];

    const summary = calculateBudgetSummary(config, movements, '2026-12-13');
    expect(summary.spendableRemaining).toBe(100_000);
    // Only the part of the 400k spent inside today's even share (500k over 11 days,
    // 45.5k) is refunded. The remaining 354.5k over the cap is not, so today is blocked.
    expect(summary.availableToday).toBe(0);
    expect(summary.isBlocked).toBe(true);
  });
});

describe('same-day refund', () => {
  it('refills today\'s cap with the refunded spending and spreads only what is left', () => {
    const config: BudgetConfig = {
      initialBalance: 100_000,
      savingsGoal: 0,
      cycleStartDate: '2026-12-25',
      cycleDays: 4,
      currencySymbol: '$',
      overspendMode: 'adjustDaily',
      smallExpenseMax: 10_000,
      largeExpenseMin: 50_000,
    };
    const movements: Movement[] = [
      { id: 'exp', type: 'expense', amount: 25_000, date: '2026-12-25', createdAt: 1, sourceOrCategory: 'Almuerzo', expenseKind: 'normal' },
      { id: 'inc', type: 'income', amount: 27_000, date: '2026-12-25', createdAt: 2, sourceOrCategory: 'Cliente' },
    ];

    const summary = calculateBudgetSummary(config, movements, '2026-12-25');
    // 102k left after the spending is spread over the 4 days, today included.
    expect(summary.availableToday).toBeCloseTo(25_500, 3);
    expect(summary.isBlocked).toBe(false);
  });
});

describe('expense classification', () => {
  it('classifies by amount using custom thresholds', () => {
    expect(classifyExpense(0, 10_000, 50_000)).toBe('normal');
    expect(classifyExpense(9_999, 10_000, 50_000)).toBe('hormiga');
    expect(classifyExpense(10_000, 10_000, 50_000)).toBe('hormiga');
    expect(classifyExpense(10_001, 10_000, 50_000)).toBe('normal');
    expect(classifyExpense(49_999, 10_000, 50_000)).toBe('normal');
    expect(classifyExpense(50_000, 10_000, 50_000)).toBe('grande');
    expect(classifyExpense(120_000, 10_000, 50_000)).toBe('grande');
  });

  it('handles custom and inverted thresholds safely', () => {
    expect(classifyExpense(5_000, 20_000, 80_000)).toBe('hormiga');
    expect(classifyExpense(30_000, 20_000, 80_000)).toBe('normal');
    expect(classifyExpense(90_000, 20_000, 80_000)).toBe('grande');
    expect(classifyExpense(15_000, 20_000, 10_000)).toBe('hormiga');
    expect(classifyExpense(25_000, 20_000, 10_000)).toBe('grande');
  });
});

describe('cycle days helpers', () => {
  it('converts between remaining days and total cycle length', () => {
    expect(getCycleDayIndex('2026-12-12', '2026-12-12')).toBe(1);
    expect(getRemainingDaysInclusive('2026-12-12', 20, '2026-12-12')).toBe(20);
    expect(getRemainingDaysInclusive('2026-12-01', 20, '2026-12-12')).toBe(9);
    expect(getCycleDaysFromRemaining('2026-12-12', 15, '2026-12-12')).toBe(15);
    expect(getCycleDaysFromRemaining('2026-12-01', 9, '2026-12-12')).toBe(20);
  });
});

describe('amount input formatting', () => {
  it('adds dot thousands separators while typing and parses them back', () => {
    expect(formatAmountInput('')).toBe('');
    expect(formatAmountInput('35000')).toBe('35.000');
    expect(formatAmountInput('1000000')).toBe('1.000.000');
    expect(formatAmountInput('1.000.000')).toBe('1.000.000');
    expect(parseAmountInput('1.000.000')).toBe(1_000_000);
    expect(parseAmountInput('35.000')).toBe(35_000);
    expect(parseAmountInput('')).toBe(0);
  });

  it('understands shorthand amounts like 40k and 1.5k', () => {
    expect(parseAmountExpression('40k')).toBe(40_000);
    expect(parseAmountExpression('40K')).toBe(40_000);
    expect(parseAmountExpression('1.5k')).toBe(1_500);
    expect(parseAmountExpression('1,5k')).toBe(1_500);
    expect(parseAmountExpression('1m')).toBe(1_000_000);
    expect(parseAmountExpression('40.000')).toBe(40_000);
    expect(parseAmountExpression('')).toBe(0);
  });
});

describe('simulatePurchase & date helpers', () => {
  it('simulates a large purchase and flags cycle shortfall if exceeded', () => {
    const summary = calculateBudgetSummary(baseConfig, [], '2026-12-12');
    const simOk = simulatePurchase(summary, 20_000);
    expect(simOk.fitsToday).toBe(true);
    expect(simOk.newAvailableToday).toBe(5_000);

    const simBig = simulatePurchase(summary, 100_000);
    expect(simBig.fitsToday).toBe(false);
    expect(simBig.newAvailableToday).toBe(-75_000);
    expect(simBig.tomorrowAllowanceIfZeroToday).toBeCloseTo(21_052.6316, 3);
    expect(simBig.exceedsEntireCycleBudget).toBe(false);

    const simTooBig = simulatePurchase(summary, 600_000);
    expect(simTooBig.exceedsEntireCycleBudget).toBe(true);
    expect(simTooBig.tomorrowAllowanceIfZeroToday).toBeCloseTo(-5_263.1579, 3);
    expect(simTooBig.cycleShortfall).toBe(100_000);
  });

  it('computes days until end of month and adds days accurately', () => {
    expect(getDaysUntilEndOfMonth('2026-12-12')).toBe(20);
    expect(addDaysToDateString('2026-12-12', 19)).toBe('2026-12-31');
  });

  it('starts a new cycle with the real balance and without double counting today', () => {
    const movements: Movement[] = [
      {
        id: 'exp-1',
        type: 'expense',
        amount: 35_000,
        date: '2026-12-12',
        createdAt: 1,
        sourceOrCategory: 'Comida',
        expenseKind: 'normal',
      },
      {
        id: 'inc-1',
        type: 'income',
        amount: 50_000,
        date: '2026-12-12',
        createdAt: 2,
        sourceOrCategory: 'Cliente',
      },
    ];

    const oldSummary = calculateBudgetSummary(baseConfig, movements, '2026-12-12');
    const nextConfig = buildNextCycleConfig(baseConfig, oldSummary, '2026-12-12');

    expect(nextConfig.initialBalance).toBe(1_000_000);
    expect(nextConfig.cycleStartDate).toBe('2026-12-12');
    expect(nextConfig.cycleDays).toBe(20);

    const newSummary = calculateBudgetSummary(nextConfig, movements, '2026-12-12');
    expect(newSummary.currentBalance).toBe(oldSummary.currentBalance);
  });
});
