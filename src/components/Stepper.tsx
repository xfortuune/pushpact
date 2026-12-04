interface Props {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  label?: string
}

/** Contador grande con botones − / + pensado para el pulgar */
export function Stepper({ value, onChange, min = 0, max = 999, label }: Props) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)))
  return (
    <div className="flex items-center justify-between gap-4">
      <button type="button" className="btn-round" onClick={() => set(value - 1)} aria-label="Menos">
        −
      </button>
      <div className="text-center">
        <input
          type="number"
          inputMode="numeric"
          className="w-28 bg-transparent text-center font-display text-7xl text-lime outline-none"
          value={value}
          onChange={(e) => set(Number(e.target.value) || min)}
        />
        {label && <div className="text-sm uppercase tracking-widest text-zinc-500">{label}</div>}
      </div>
      <button type="button" className="btn-round" onClick={() => set(value + 1)} aria-label="Más">
        +
      </button>
    </div>
  )
}
