import { useId, useState } from 'react'
import type { DraftDistribution, ModelDraft } from './simulation'
import { formatNumber, limits } from './simulation'

type NumberFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  min: number
  max: number
  step?: 'any' | 1
  unit?: string
  inputId?: string
  issue?: string
}

export function NumberField({ label, value, onChange, min, max, step = 1, unit, inputId, issue }: NumberFieldProps) {
  const generatedId = useId()
  const id = inputId ?? generatedId
  const [touched, setTouched] = useState(false)
  const numeric = value.trim() === '' ? Number.NaN : Number(value)
  const invalid = Boolean(issue) || (touched && (!Number.isFinite(numeric) || numeric < min || numeric > max || (step === 1 && !Number.isInteger(numeric))))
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
      {invalid ? <span className="field__hint" id={`${id}-hint`}>{issue ?? <>{step === 1 ? 'Entero' : 'Número'} entre {formatNumber(min)} y {formatNumber(max)}.</>}</span> : null}
    </div>
  )
}

export function DistributionFields({
  value,
  onChange,
  label,
  durationLabel,
  inputId,
  issue,
}: {
  value: DraftDistribution
  onChange: (value: DraftDistribution) => void
  label: string
  durationLabel: string
  inputId?: string
  issue?: string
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
        inputId={inputId}
        issue={issue}
      />
    </>
  )
}

type ParameterField = 'horizon' | 'seed' | 'replications' | 'arrivalInterval' | 'arrivalLimit'

export function editorFieldId(field: string) {
  return `editor-field-${field}`
}

export function SimulationParameterFields({ draft, update, editor = false, issues }: {
  draft: ModelDraft
  update: (values: Partial<ModelDraft>, group?: string) => void
  editor?: boolean
  issues?: Partial<Record<ParameterField, string>>
}) {
  const arrivals = draft.arrivals
  function fieldOptions(field: ParameterField) {
    return { inputId: editor ? editorFieldId(field) : undefined, issue: issues?.[field] }
  }
  return (
    <div className="run-config__content">
      <fieldset>
        <legend>Ejecución</legend>
        <div className="run-config__fields">
          <NumberField
            label="Horizonte (min)"
            unit="min"
            value={draft.horizon}
            onChange={(horizon) => update({ horizon }, 'horizon')}
            min={limits.durationMin}
            max={limits.durationMax}
            step="any"
            {...fieldOptions('horizon')}
          />
          <NumberField label="Semilla" value={draft.seed} onChange={(seed) => update({ seed }, 'seed')} min={0} max={limits.seed} {...fieldOptions('seed')} />
          <NumberField
            label="Réplicas"
            value={draft.replications}
            onChange={(replications) => update({ replications }, 'replications')}
            min={1}
            max={limits.replications}
            {...fieldOptions('replications')}
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Llegadas</legend>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={arrivals.enabled}
            onChange={(event) => update({ arrivals: { ...arrivals, enabled: event.target.checked } })}
          />
          Generar llegadas
        </label>
        {arrivals.enabled ? (
          <div className="run-config__fields">
            <DistributionFields
              label="Distribución de llegadas"
              durationLabel="Intervalo de llegada"
              value={arrivals.interval}
              onChange={(interval) => update({ arrivals: { ...arrivals, interval } }, interval.kind === arrivals.interval.kind ? 'arrivalInterval' : undefined)}
              {...fieldOptions('arrivalInterval')}
            />
            <NumberField
              label="Límite de llegadas"
              value={arrivals.limit}
              onChange={(limit) => update({ arrivals: { ...arrivals, limit } }, 'arrivalLimit')}
              min={0}
              max={limits.arrivalLimit}
              {...fieldOptions('arrivalLimit')}
            />
          </div>
        ) : null}
      </fieldset>
    </div>
  )
}
