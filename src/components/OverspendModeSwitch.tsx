import React from 'react';
import { Check, X } from 'lucide-react';
import type { OverspendMode } from '../types/finance';

interface OverspendModeSwitchProps {
  mode: OverspendMode;
  onChange: (mode: OverspendMode) => void;
}

/**
 * Simple sliding toggle for what happens when the user overspends.
 * Off (knob left, ✕) = lower the daily cap · On (knob right, ✓) = keep the
 * daily plan and block spending once the accumulated allowance goes negative.
 * Applies the change right away without touching the rest of the budget.
 */
export const OverspendModeSwitch: React.FC<OverspendModeSwitchProps> = ({
  mode,
  onChange,
}) => {
  const isBlock = mode === 'keepDaily';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isBlock}
      aria-label="Si te pasás del tope: bloquear si me paso"
      title={isBlock ? 'Bloquear si me paso' : 'Bajar el tope'}
      className={`toggle-switch ${isBlock ? 'is-on' : ''}`}
      onClick={() => onChange(isBlock ? 'adjustDaily' : 'keepDaily')}
    >
      <span className="toggle-switch-icon toggle-switch-icon-on" aria-hidden="true">
        <Check size={13} strokeWidth={3.2} />
      </span>
      <span className="toggle-switch-icon toggle-switch-icon-off" aria-hidden="true">
        <X size={13} strokeWidth={3.2} />
      </span>
      <span className="toggle-switch-knob" aria-hidden="true" />
    </button>
  );
};
