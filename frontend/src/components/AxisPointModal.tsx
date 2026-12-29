import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { AxisPointModalProps } from "../types/api";

// "2,5" ve "1e-3" gibi girişleri kabul eder; sayı değilse null döner
function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(",", ".");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export default function AxisPointModal(props: AxisPointModalProps) {
  if (!props.isOpen) return null;
  // key değişince form sıfırlanır, eski noktanın değerleri kalmaz
  return <ModalForm key={`${props.pointIndex}-${props.px}-${props.py}`} {...props} />;
}

function ModalForm({ pointIndex, onConfirm, onCancel }: AxisPointModalProps) {
  const [xText, setXText] = useState("");
  const [yText, setYText] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const realX = parseNumber(xText);
  const realY = parseNumber(yText);

  // Esc, odak nerede olursa olsun iptal eder
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  // Enter tuşu da formu gönderir
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (realX !== null && realY !== null) onConfirm(realX, realY);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/40 p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="axis-modal-title"
        noValidate
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-lg border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl"
      >
        <h2 id="axis-modal-title" className="text-base font-semibold">
          {pointIndex + 1}. nokta: Tıkladığın yerin değeri ne?
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Eksenlerde yazan sayılara bakıp ikisini de gir.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <NumberField
            label="X (alttaki eksen)"
            text={xText}
            onChange={setXText}
            invalid={submitted && realX === null}
            autoFocus
          />
          <NumberField
            label="Y (soldaki eksen)"
            text={yText}
            onChange={setYText}
            invalid={submitted && realY === null}
          />
        </div>

        <div className="mt-5 flex justify-end gap-2 text-sm">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800"
          >
            İptal
          </button>
          <button
            type="submit"
            className="rounded-md bg-cyan-400 px-4 py-2 font-medium text-slate-950 hover:bg-cyan-300"
          >
            Noktayı ekle
          </button>
        </div>
      </form>
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  text: string;
  onChange: (text: string) => void;
  invalid: boolean;
  autoFocus?: boolean;
}

function NumberField({ label, text, onChange, invalid, autoFocus }: NumberFieldProps) {
  return (
    <label className="block text-sm text-slate-300">
      {label}
      <input
        type="text"
        inputMode="text"
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1 w-full rounded-md border bg-slate-950 px-3 py-2 text-slate-100 tabular-nums outline-none focus:border-cyan-400 ${
          invalid ? "border-red-400" : "border-slate-700"
        }`}
      />
      {invalid && <span className="mt-1 block text-xs text-red-400">Geçerli bir sayı gir</span>}
    </label>
  );
}
