"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import type { CodeLanguage } from "../../../../lib/rich-text-parser";

const AVAILABLE_CODE_LANGUAGES: Array<{ value: CodeLanguage; label: string }> = [
  { value: "python", label: "Python" },
  { value: "matlab", label: "MATLAB / Octave" },
  { value: "cpp", label: "C++" },
  { value: "c", label: "C" },
  { value: "java", label: "Java" },
  { value: "sql", label: "SQL" },
  { value: "typescript", label: "TypeScript" },
  { value: "javascript", label: "JavaScript" },
  { value: "html", label: "HTML / XML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "bash", label: "Bash / Shell" },
  { value: "plain", label: "Texto plano" },
];

export type ActiveModal =
  | { type: "code"; initialSource: string; initialLanguage: CodeLanguage }
  | { type: "formula"; initialExpression: string; display: boolean }
  | { type: "link"; initialText: string; initialHref: string }
  | { type: "table"; rows: number; cols: number };

export function CodeModal({
  initialLanguage,
  initialSource,
  onCancel,
  onSubmit,
}: {
  initialLanguage: CodeLanguage;
  initialSource: string;
  onCancel: () => void;
  onSubmit: (language: CodeLanguage, code: string) => void;
}) {
  const [language, setLanguage] = useState<CodeLanguage>(initialLanguage);
  const [code, setCode] = useState(initialSource);
  const selectRef = useRef<HTMLSelectElement>(null);

  const handleSubmit = () => {
    onSubmit(language, code);
  };

  useEffect(() => {
    selectRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div className="editor-modal-backdrop">
      <button
        aria-label="Cerrar modal"
        className="editor-modal-overlay"
        onClick={onCancel}
        tabIndex={-1}
        type="button"
      />
      <dialog
        aria-labelledby="code-modal-title"
        aria-modal="true"
        className="editor-modal-card"
        open
      >
        <div className="editor-modal-head">
          <h3 id="code-modal-title">Insertar bloque de código</h3>
          <button
            aria-label="Cerrar modal"
            className="editor-modal-close"
            onClick={onCancel}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className="editor-modal-form">
          <label className="editor-modal-field">
            <span>Lenguaje de programación</span>
            <select
              onChange={(event) => setLanguage(event.target.value as CodeLanguage)}
              ref={selectRef}
              value={language}
            >
              {AVAILABLE_CODE_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
          <label className="editor-modal-field">
            <span>Código</span>
            <textarea
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Escribe o pega aquí el código..."
              rows={6}
              value={code}
            />
          </label>
          <div className="editor-modal-actions">
            <button className="editor-modal-btn-cancel" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button className="editor-modal-btn-submit" onClick={handleSubmit} type="button">
              Insertar código
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function FormulaModal({
  display: initialDisplay,
  initialExpression,
  onCancel,
  onSubmit,
}: {
  display: boolean;
  initialExpression: string;
  onCancel: () => void;
  onSubmit: (expression: string, display: boolean) => void;
}) {
  const [expression, setExpression] = useState(initialExpression);
  const [display, setDisplay] = useState(initialDisplay);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = () => {
    onSubmit(expression, display);
  };

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div className="editor-modal-backdrop">
      <button
        aria-label="Cerrar modal"
        className="editor-modal-overlay"
        onClick={onCancel}
        tabIndex={-1}
        type="button"
      />
      <dialog
        aria-labelledby="formula-modal-title"
        aria-modal="true"
        className="editor-modal-card"
        open
      >
        <div className="editor-modal-head">
          <h3 id="formula-modal-title">Insertar fórmula matemática</h3>
          <button
            aria-label="Cerrar modal"
            className="editor-modal-close"
            onClick={onCancel}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className="editor-modal-form">
          <label className="editor-modal-field">
            <span>Expresión en LaTeX</span>
            <textarea
              onChange={(event) => setExpression(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ej: \sum_{i=1}^n x_i = 0  o  f(x) = \frac{a}{b}"
              ref={textareaRef}
              rows={3}
              value={expression}
            />
          </label>
          <div className="editor-modal-field">
            <span>Disposición</span>
            <div className="editor-modal-radio-group">
              <label className="editor-modal-radio-label">
                <input
                  checked={!display}
                  name="latex-display"
                  onChange={() => setDisplay(false)}
                  type="radio"
                />
                <span>En línea ($...$)</span>
              </label>
              <label className="editor-modal-radio-label">
                <input
                  checked={display}
                  name="latex-display"
                  onChange={() => setDisplay(true)}
                  type="radio"
                />
                <span>Bloque centrado ($$...$$)</span>
              </label>
            </div>
          </div>
          <div className="editor-modal-actions">
            <button className="editor-modal-btn-cancel" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button className="editor-modal-btn-submit" onClick={handleSubmit} type="button">
              Insertar fórmula
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function LinkModal({
  initialHref,
  initialText,
  onCancel,
  onSubmit,
}: {
  initialHref: string;
  initialText: string;
  onCancel: () => void;
  onSubmit: (text: string, href: string) => void;
}) {
  const [text, setText] = useState(initialText);
  const [href, setHref] = useState(initialHref);
  const textRef = useRef<HTMLInputElement>(null);
  const hrefRef = useRef<HTMLInputElement>(null);

  const handleSubmit = () => {
    onSubmit(text, href);
  };

  useEffect(() => {
    if (initialText) {
      hrefRef.current?.focus();
    } else {
      textRef.current?.focus();
    }
  }, [initialText]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div className="editor-modal-backdrop">
      <button
        aria-label="Cerrar modal"
        className="editor-modal-overlay"
        onClick={onCancel}
        tabIndex={-1}
        type="button"
      />
      <dialog
        aria-labelledby="link-modal-title"
        aria-modal="true"
        className="editor-modal-card"
        open
      >
        <div className="editor-modal-head">
          <h3 id="link-modal-title">Insertar enlace</h3>
          <button
            aria-label="Cerrar modal"
            className="editor-modal-close"
            onClick={onCancel}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className="editor-modal-form">
          <label className="editor-modal-field">
            <span>Texto a mostrar</span>
            <input
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ej: Drive del ramo, apunte en PDF..."
              ref={textRef}
              type="text"
              value={text}
            />
          </label>
          <label className="editor-modal-field">
            <span>Dirección URL</span>
            <input
              onChange={(event) => setHref(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="https://..."
              ref={hrefRef}
              type="url"
              value={href}
            />
          </label>
          <div className="editor-modal-actions">
            <button className="editor-modal-btn-cancel" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button className="editor-modal-btn-submit" onClick={handleSubmit} type="button">
              Insertar enlace
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function TableModal({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (rows: number, cols: number) => void;
}) {
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(2);
  const rowsRef = useRef<HTMLInputElement>(null);

  const handleSubmit = () => {
    onSubmit(rows, cols);
  };

  useEffect(() => {
    rowsRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div className="editor-modal-backdrop">
      <button
        aria-label="Cerrar modal"
        className="editor-modal-overlay"
        onClick={onCancel}
        tabIndex={-1}
        type="button"
      />
      <dialog
        aria-labelledby="table-modal-title"
        aria-modal="true"
        className="editor-modal-card"
        open
      >
        <div className="editor-modal-head">
          <h3 id="table-modal-title">Insertar tabla</h3>
          <button
            aria-label="Cerrar modal"
            className="editor-modal-close"
            onClick={onCancel}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className="editor-modal-form">
          <div className="editor-modal-grid-2">
            <label className="editor-modal-field">
              <span>Filas</span>
              <input
                max={20}
                min={2}
                onChange={(event) => {
                  const val = Number.parseInt(event.target.value, 10);
                  if (!Number.isNaN(val)) {
                    setRows(Math.max(2, Math.min(20, val)));
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleSubmit();
                  }
                }}
                ref={rowsRef}
                type="number"
                value={rows}
              />
            </label>
            <label className="editor-modal-field">
              <span>Columnas</span>
              <input
                max={10}
                min={1}
                onChange={(event) => {
                  const val = Number.parseInt(event.target.value, 10);
                  if (!Number.isNaN(val)) {
                    setCols(Math.max(1, Math.min(10, val)));
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleSubmit();
                  }
                }}
                type="number"
                value={cols}
              />
            </label>
          </div>
          <div className="editor-modal-actions">
            <button className="editor-modal-btn-cancel" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button className="editor-modal-btn-submit" onClick={handleSubmit} type="button">
              Insertar tabla
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
