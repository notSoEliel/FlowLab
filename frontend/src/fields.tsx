import { useId, useState } from 'react'
import type { DraftDistribution } from './simulation'
import { formatNumber, limits } from './simulation'

type NumberFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  min: number
  max: number
  step?: 'any' | 1
  unit?: string
}

export function NumberField({ label, value, onChange, min, max, step = 1, unit }: NumberFieldProps) {
  const id = useId()
  const [touched, setTouched] = useState(false)
  const numeric = value.trim() === '' ? Number.NaN : Number(value)
  const invalid = touched && (!Number.isFinite(numeric) || numeric < min || numeric > max || (step === 1 && !Number.isInteger(numeric)))
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field__input">
        <input
          id={id}
          type="number"
          inputMode={step === 'any' ? 'decimal' : 'numeric'}
          min={min}
          max={max}
          step={step}
          required
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-hint` : undefined}
          onBlur={() => setTouched(true)}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit ? <span aria-hidden="true" className="field__unit">{unit}</span> : null}
      </div>
      {invalid ? <span className="field__hint" id={`${id}-hint`}>{step === 1 ? 'Entero' : 'Número'} entre {formatNumber(min)} y {formatNumber(max)}.</span> : null}
    </div>
  )
}

export function DistributionFields({
  value,
  onChange,
  label,
  durationLabel,
}: {
  value: DraftDistribution
  onChange: (value: DraftDistribution) => void
  label: string
  durationLabel: string
}) {
  const id = useId()
  return (
    <>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          value={value.kind}
          onChange={(event) => onChange({ ...value, kind: event.target.value === 'exponential' ? 'exponential' : 'constant' })}
        >
          <option value="constant">Constante</option>
          <option value="exponential">Exponencial</option>
        </select>
      </div>
      <NumberField
        label={value.kind === 'exponential' ? `${durationLabel} medio (min)` : `${durationLabel} (min)`}
        value={value.time}
        onChange={(time) => onChange({ ...value, time })}
        min={limits.durationMin}
        max={limits.durationMax}
        step="any"
        unit="min"
      />
    </>
  )
}
