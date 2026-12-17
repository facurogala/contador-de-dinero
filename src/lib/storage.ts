import type { BudgetConfig, IncomeCategory, Movement } from '../types/finance';
import { getDaysUntilEndOfMonth, getLocalDateString } from './budget';

const STORAGE_KEY = 'contador_dinero_state_v1';

export const DEFAULT_INCOME_ORIGINS = [
  'Sueldo',
  'Cliente',
  'Venta',
  'Transferencia',
  'Efectivo',
  'Changa / Extra',
];

export const DEFAULT_EXPENSE_CATEGORIES = ['Comida', 'Servicios', 'Gastos varios'];

export interface PersistedState {
  config: BudgetConfig;
  movements: Movement[];
  customIncomeCategories: IncomeCategory[];
  hasConfigured: boolean;
}

export function createDefaultConfig(today: string = getLocalDateString()): BudgetConfig {
  return {
    initialBalance: 0,
    savingsGoal: 0,
    cycleStartDate: today,
    cycleDays: getDaysUntilEndOfMonth(today),
    currencySymbol: '$',
    overspendMode: 'adjustDaily',
    smallExpenseMax: 10_000,
    largeExpenseMin: 50_000,
  };
}

function normalizeIncomeCategories(
  parsedCategories: unknown,
  legacyOrigins: unknown
): IncomeCategory[] {
  const result: IncomeCategory[] = [];

  const addCategory = (category: IncomeCategory) => {
    const name = typeof category.name === 'string' ? category.name.trim() : '';
    if (!name) return;
    if (
      DEFAULT_INCOME_ORIGINS.some(
        (origin) => origin.toLowerCase() === name.toLowerCase()
      )
    ) {
      return;
    }
    if (result.some((item) => item.name.toLowerCase() === name.toLowerCase())) return;

    result.push({
      id:
        typeof category.id === 'string' && category.id
          ? category.id
          : `cat-${result.length}-${name}`,
      name,
      amount:
        typeof category.amount === 'number' &&
        Number.isFinite(category.amount) &&
        category.amount > 0
          ? Math.round(category.amount)
          : undefined,
    });
  };

  if (Array.isArray(parsedCategories)) {
    for (const category of parsedCategories) {
      if (category && typeof category === 'object') {
        addCategory(category as IncomeCategory);
      }
    }
  }

  // Migration from the old customIncomeOrigins string array.
  if (Array.isArray(legacyOrigins)) {
    for (const name of legacyOrigins) {
      if (typeof name === 'string') {
        addCategory({ id: `legacy-${name}`, name });
      }
    }
  }

  return result;
}

export function loadPersistedState(): PersistedState {
  const today = getLocalDateString();
  const fallback: PersistedState = {
    config: createDefaultConfig(today),
    movements: [],
    customIncomeCategories: [],
    hasConfigured: false,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState> & {
      customIncomeOrigins?: unknown;
    };
    if (!parsed || typeof parsed !== 'object') return fallback;

    return {
      config: {
        ...fallback.config,
        ...(parsed.config ?? {}),
      },
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      customIncomeCategories: normalizeIncomeCategories(
        parsed.customIncomeCategories,
        parsed.customIncomeOrigins
      ),
      hasConfigured: Boolean(parsed.hasConfigured),
    };
  } catch {
    return fallback;
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
