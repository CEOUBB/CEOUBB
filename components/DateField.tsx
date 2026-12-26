"use client";

import { useId, useRef } from "react";
import { CalendarBlank } from "@phosphor-icons/react";
import { completedDate, dateFieldText, isIsoDate, typedDate } from "../lib/planner";

export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
}) {
  const id = useId();
  const pickerRef = useRef<HTMLInputElement>(null);

  return (
    <div className="date-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          autoComplete="off"
          id={id}
          inputMode="numeric"
          maxLength={10}
          onBlur={() => {
            const completed = completedDate(value);

            if (completed !== value) onChange(completed);
          }}
          onChange={(event) => onChange(typedDate(event.target.value))}
          placeholder="dd/mm/aaaa"
          required={required}
          value={dateFieldText(value)}
        />
        <input
          aria-hidden="true"
          form=""
          max={max}
          min={min}
          onChange={(event) => onChange(event.target.value)}
          ref={pickerRef}
          tabIndex={-1}
          type="date"
          value={isIsoDate(value) ? value : ""}
        />
        <button
          aria-label={`${label}: elegir en el calendario`}
          onClick={() => pickerRef.current?.showPicker()}
          type="button"
        >
          <CalendarBlank aria-hidden="true" size={17} />
        </button>
      </div>
    </div>
  );
}
