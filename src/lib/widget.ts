import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BudgetSummary } from '../types/finance';
import { formatMoney } from './budget';

interface TodayWidgetPlugin {
  update(options: {
    amount: string;
    subtitle: string;
    status: 'ok' | 'warn' | 'danger';
    days: number;
    progress: number;
  }): Promise<void>;
}

const TodayWidget = registerPlugin<TodayWidgetPlugin>('TodayWidget');

/**
 * Pushes the current daily available amount to the native Android home-screen widget.
 * On web/iOS this is a no-op (the iOS widget needs a separate WidgetKit extension).
 */
export async function updateTodayWidget(summary: BudgetSummary): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

  const isNegative = summary.availableToday < 0;
  const isTight =
    !isNegative &&
    summary.dailyBaseAllowance > 0 &&
    summary.availableToday < summary.dailyBaseAllowance * 0.3;

  const status = isNegative ? 'danger' : isTight ? 'warn' : 'ok';
  const amount = formatMoney(summary.availableToday);
  const days = Math.max(0, summary.daysRemaining);
  const progress =
    summary.totalDays > 0
      ? Math.min(1, Math.max(0, summary.daysElapsed / summary.totalDays))
      : 0;
  const subtitle = isNegative
    ? `Excedido ${formatMoney(Math.abs(summary.availableToday))}`
    : `Día ${summary.daysElapsed} de ${summary.totalDays}`;

  try {
    await TodayWidget.update({ amount, subtitle, status, days, progress });
  } catch {
    // Ignore when the native widget bridge is not available.
  }
}
