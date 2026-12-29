import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { AxisPointModalProps } from "../types/api";

const WIDTH = 360;
const HEIGHT = 240;
const GAP = 40; // kutu ile tıklanan nokta arasındaki boşluk

// Kutuyu noktanın yanına koyar; sığmazsa öbür tarafa geçer, ekrandan taşmaz
function getPosition({ x, y }: { x: number; y: number }) {
  const left = x + GAP + WIDTH > window.innerWidth ? x - GAP - WIDTH : x + GAP;
  const top = y > window.innerHeight / 2 ? y - HEIGHT - GAP : y + GAP;
  return { left: Math.max(left, 8), top: Math.max(top, 8), width: WIDTH };
}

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

function ModalForm({ pointIndex, screen, onConfirm, onCancel }: AxisPointModalProps) {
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
    <div className="fixed inset-0 z-50">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="axis-modal-title"
        noValidate
        onSubmit={handleSubmit}
        style={getPosition(screen)}
        className="absolute rounded-lg border border-line bg-panel p-5 text-ink shadow-2xl"
      >
        <h2 id="axis-modal-title" className="text-base font-semibold">
          {pointIndex + 1}. nokta: Tıkladığın yerin değeri ne?
        </h2>
        <p className="mt-1 text-sm text-muted">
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
            className="rounded-md border border-line px-4 py-2 text-ink hover:bg-soft"
          >
            İptal
          </button>
          <button
            type="submit"
            className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-dark"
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
    <label className="block text-sm text-ink">
      {label}
      <input
        type="text"
        inputMode="text"
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1 w-full rounded-md border bg-paper px-3 py-2 text-ink tabular-nums outline-none focus:border-accent ${
          invalid ? "border-danger" : "border-line"
        }`}
      />
      {invalid && <span className="mt-1 block text-xs text-danger">Geçerli bir sayı gir</span>}
    </label>
  );
}
