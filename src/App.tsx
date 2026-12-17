import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Home, List, PiggyBank, Plus, Settings } from 'lucide-react';
import type {
  BudgetConfig,
  ExpenseKind,
  Movement,
  MovementType,
  OverspendMode,
} from './types/finance';
import {
  buildNextCycleConfig,
  calculateBudgetSummary,
  formatMoney,
  getLocalDateString,
} from './lib/budget';
import {
  createDefaultConfig,
  DEFAULT_INCOME_ORIGINS,
  loadPersistedState,
  savePersistedState,
  type PersistedState,
} from './lib/storage';
import { initNativeChrome } from './lib/capacitor';
import { updateTodayWidget } from './lib/widget';
import { TodayTab } from './components/TodayTab';
import { MovementsTab } from './components/MovementsTab';
import { PlanTab } from './components/PlanTab';
import { MovementSheet } from './components/MovementSheet';

type TabId = 'today' | 'movements' | 'plan';

interface SnackbarState {
  message: string;
  undoMovement?: Movement;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const App: React.FC = () => {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetType, setSheetType] = useState<MovementType>('expense');
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void initNativeChrome();
  }, []);

  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const showSnackbar = (message: string, undoMovement?: Movement) => {
    if (snackbarTimerRef.current !== null) {
      window.clearTimeout(snackbarTimerRef.current);
    }
    setSnackbar({ message, undoMovement });
    snackbarTimerRef.current = window.setTimeout(() => {
      setSnackbar(null);
    }, 4000);
  };

  const today = getLocalDateString();

  const summary = useMemo(
    () => calculateBudgetSummary(state.config, state.movements, today),
    [state.config, state.movements, today]
  );

  useEffect(() => {
    void updateTodayWidget(summary);
  }, [summary]);

  const sortedMovements = useMemo(() => {
    return [...state.movements].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt - a.createdAt;
    });
  }, [state.movements]);

  const handleOpenSheet = (type: MovementType) => {
    setSheetType(type);
    setSheetOpen(true);
  };

  const handleSaveMovement = (payload: {
    type: MovementType;
    amount: number;
    sourceOrCategory: string;
    date: string;
    note?: string;
    expenseKind?: ExpenseKind;
  }) => {
    const newMovement: Movement = {
      id: generateId(),
      type: payload.type,
      amount: payload.amount,
      date: payload.date,
      createdAt: Date.now(),
      sourceOrCategory: payload.sourceOrCategory,
      note: payload.note,
      expenseKind: payload.expenseKind,
    };

    setState((prev) => {
      const cleanSource = payload.sourceOrCategory.trim();
      const isDefaultOrigin = DEFAULT_INCOME_ORIGINS.some(
        (origin) => origin.toLowerCase() === cleanSource.toLowerCase()
      );
      const alreadyExists = prev.customIncomeCategories.some(
        (category) => category.name.toLowerCase() === cleanSource.toLowerCase()
      );
      const nextCategories =
        payload.type === 'income' &&
        cleanSource.length > 0 &&
        !isDefaultOrigin &&
        !alreadyExists
          ? [
              ...prev.customIncomeCategories,
              { id: generateId(), name: cleanSource, amount: payload.amount },
            ]
          : prev.customIncomeCategories;

      return {
        ...prev,
        hasConfigured: true,
        customIncomeCategories: nextCategories,
        movements: [newMovement, ...prev.movements],
      };
    });

    showSnackbar(
      payload.type === 'income'
        ? `Pago de ${formatMoney(payload.amount)} guardado`
        : `Gasto de ${formatMoney(payload.amount)} guardado`
    );
  };

  const handleDeleteMovement = (id: string) => {
    const target = state.movements.find((m) => m.id === id);
    if (!target) return;

    setState((prev) => ({
      ...prev,
      movements: prev.movements.filter((m) => m.id !== id),
    }));
    showSnackbar('Movimiento eliminado', target);
  };

  const handleUndoDelete = () => {
    if (!snackbar?.undoMovement) return;
    const restored = snackbar.undoMovement;
    setState((prev) => ({
      ...prev,
      movements: [restored, ...prev.movements],
    }));
    setSnackbar(null);
  };

  const handleUpdateConfig = (nextConfig: BudgetConfig) => {
    setState((prev) => ({
      ...prev,
      config: nextConfig,
      hasConfigured: true,
    }));
    showSnackbar('Meta y presupuesto actualizados');
  };

  const handleUpdateOverspendMode = (mode: OverspendMode) => {
    setState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        overspendMode: mode,
      },
    }));
    showSnackbar(
      mode === 'keepDaily'
        ? 'Modo bloquear gasto activado'
        : 'Modo bajar el tope activado'
    );
  };

  const handleUpdateSavingsGoal = (goal: number) => {
    const cleanGoal = Math.max(0, Math.round(goal));
    setState((prev) => ({
      ...prev,
      hasConfigured: true,
      config: {
        ...prev.config,
        savingsGoal: cleanGoal,
      },
    }));
    showSnackbar(`Meta de ahorro actualizada: ${formatMoney(cleanGoal)}`);
  };

  const handleAddIncomeCategory = (name: string, amount: number) => {
    const cleanName = name.trim();
    if (!cleanName) return;

    const alreadyExists =
      state.customIncomeCategories.some(
        (category) => category.name.toLowerCase() === cleanName.toLowerCase()
      ) ||
      DEFAULT_INCOME_ORIGINS.some(
        (origin) => origin.toLowerCase() === cleanName.toLowerCase()
      );

    if (alreadyExists) {
      showSnackbar('Esa categoría ya existe');
      return;
    }

    setState((prev) => ({
      ...prev,
      hasConfigured: true,
      customIncomeCategories: [
        ...prev.customIncomeCategories,
        {
          id: generateId(),
          name: cleanName,
          amount: amount > 0 ? Math.round(amount) : undefined,
        },
      ],
    }));
    showSnackbar(`Categoría "${cleanName}" agregada`);
  };

  const handleDeleteIncomeCategory = (id: string) => {
    setState((prev) => ({
      ...prev,
      customIncomeCategories: prev.customIncomeCategories.filter(
        (category) => category.id !== id
      ),
    }));
    showSnackbar('Categoría eliminada');
  };

  const handleStartNewCycle = () => {
    const nextConfig = buildNextCycleConfig(state.config, summary, getLocalDateString());

    setState((prev) => ({
      ...prev,
      hasConfigured: true,
      config: nextConfig,
    }));
    setActiveTab('today');
    showSnackbar(`Ciclo nuevo con ${formatMoney(nextConfig.initialBalance)}`);
  };

  const handleLoadExample = () => {
    const currentToday = getLocalDateString();
    setState((prev) => ({
      ...prev,
      hasConfigured: true,
      config: {
        initialBalance: 1_000_000,
        savingsGoal: 500_000,
        cycleStartDate: currentToday,
        cycleDays: 20,
        currencySymbol: '$',
        overspendMode: 'adjustDaily',
        smallExpenseMax: 10_000,
        largeExpenseMin: 50_000,
      },
      movements: [],
    }));
    setActiveTab('today');
    showSnackbar('Ejemplo cargado: $1M inicial, meta $500k (20 días = $25k/día)');
  };

  const handleResetAll = () => {
    const currentToday = getLocalDateString();
    setState({
      config: createDefaultConfig(currentToday),
      movements: [],
      customIncomeCategories: [],
      hasConfigured: false,
    });
    setActiveTab('today');
    showSnackbar('Ciclo reiniciado');
  };

  return (
    <div className="app-shell">
      {/* Classic Android Material Top AppBar */}
      <header className="top-appbar">
        <div className="appbar-left">
          <span className="appbar-title">Contador de Dinero</span>
          {activeTab !== 'today' && (
            <span className="appbar-subtitle">
              Saldo: {formatMoney(summary.currentBalance)}
            </span>
          )}
        </div>
        <button
          type="button"
          className="appbar-icon-btn"
          onClick={() => setActiveTab('plan')}
          aria-label="Configurar meta"
          title="Meta y simulador"
        >
          <Settings size={22} />
        </button>
      </header>

      {/* Scrollable Body */}
      <main className="main-scroll">
        {activeTab === 'today' && (
          <TodayTab
            summary={summary}
            movements={sortedMovements}
            hasConfigured={state.hasConfigured}
            onOpenSheet={handleOpenSheet}
            onGoToPlan={() => setActiveTab('plan')}
            onLoadExample={handleLoadExample}
            onStartNewCycle={handleStartNewCycle}
            onDeleteMovement={handleDeleteMovement}
            onUpdateOverspendMode={handleUpdateOverspendMode}
          />
        )}

        {activeTab === 'movements' && (
          <MovementsTab
            movements={sortedMovements}
            summary={summary}
            onDeleteMovement={handleDeleteMovement}
          />
        )}

        {activeTab === 'plan' && (
          <PlanTab
            config={state.config}
            summary={summary}
            incomeCategories={state.customIncomeCategories}
            onUpdateConfig={handleUpdateConfig}
            onUpdateOverspendMode={handleUpdateOverspendMode}
            onUpdateSavingsGoal={handleUpdateSavingsGoal}
            onLoadExample={handleLoadExample}
            onAddIncomeCategory={handleAddIncomeCategory}
            onDeleteIncomeCategory={handleDeleteIncomeCategory}
            onResetAll={handleResetAll}
          />
        )}
      </main>

      {/* Floating Action Button on Movements tab */}
      {activeTab === 'movements' && (
        <button
          type="button"
          className="fab-btn"
          onClick={() => handleOpenSheet('expense')}
          aria-label="Anotar movimiento"
        >
          <Plus size={26} />
        </button>
      )}

      {/* Classic Android Snackbar */}
      {snackbar && (
        <div className="snackbar" role="status">
          <span>{snackbar.message}</span>
          {snackbar.undoMovement && (
            <button
              type="button"
              className="snackbar-action"
              onClick={handleUndoDelete}
            >
              DESHACER
            </button>
          )}
        </div>
      )}

      {/* Classic Android Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        <button
          type="button"
          className={`nav-item ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          <Home size={22} />
          <span>Hoy</span>
        </button>
        <button
          type="button"
          className={`nav-item ${activeTab === 'movements' ? 'active' : ''}`}
          onClick={() => setActiveTab('movements')}
        >
          <List size={22} />
          <span>Movimientos</span>
        </button>
        <button
          type="button"
          className={`nav-item ${activeTab === 'plan' ? 'active' : ''}`}
          onClick={() => setActiveTab('plan')}
        >
          <PiggyBank size={22} />
          <span>Meta y Simulador</span>
        </button>
      </nav>

      {/* Bottom Sheet for Quick Add */}
      <MovementSheet
        isOpen={sheetOpen}
        initialType={sheetType}
        summary={summary}
        config={state.config}
        incomeCategories={state.customIncomeCategories}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveMovement}
      />
    </div>
  );
};
export default App;
