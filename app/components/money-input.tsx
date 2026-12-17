"use client";

import type { InputHTMLAttributes } from "react";
import { formatMoneyInputText } from "../lib/money-input";

type MoneyInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "inputMode"
> & {
  /** Current text (already comma-formatted while typing). */
  value: string;
  onValueChange: (value: string) => void;
};

/**
 * Money text field: decimal keypad, live comma grouping, and invalid text
 * left in place so the caller can show an inline error. Parsing/validation
 * is the caller's job via parseMoneyInput — blank stays blank (unknown),
 * never zero.
 */
export function MoneyInput({
  value,
  onValueChange,
  autoComplete = "off",
  ...props
}: MoneyInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete={autoComplete}
      value={value}
      onChange={(event) =>
        onValueChange(formatMoneyInputText(event.target.value))
      }
    />
  );
}
