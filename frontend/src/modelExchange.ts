import { formatNumber, limits } from './simulation'
import type { Distribution, SimulationRequest } from './simulation'

export const modelFileBytesLimit = 64 * 1024

const integerFields = new Set(['schema_version', 'seed', 'replications', 'limit', 'capacity'])
const configKeys = ['schema_version', 'horizon_minutes', 'seed', 'replications', 'arrivals', 'stations']
const stationKeys = ['id', 'name', 'capacity', 'service']
const arrivalKeys = ['interval', 'limit']

function modelObject(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error(`${label} debe ser un objeto JSON.`)
  }
  return value as Record<string, unknown>
}

function requireKeys(record: Record<string, unknown>, keys: readonly string[], label: string) {
  const missing = keys.find((key) => !Object.hasOwn(record, key))
  if (missing) throw new Error(`${label} debe incluir el campo «${missing}».`)
  if (Object.keys(record).length !== keys.length) {
    throw new Error(`Elimina los campos no reconocidos en ${label.toLocaleLowerCase('es-PA')}.`)
  }
}

function numberInRange(value: unknown, label: string, minimum: number, maximum: number, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum ||
    (integer && !Number.isInteger(value))) {
    const range = `entre ${formatNumber(minimum)} y ${formatNumber(maximum)}`
    throw new Error(`${label} debe ser un número ${integer ? 'entero ' : ''}${range}.`)
  }
  return value === 0 ? 0 : value
}

function minutes(value: unknown, label: string) {
  return numberInRange(value, label, limits.durationMin, limits.durationMax)
}

function readDistribution(value: unknown, label: string): Distribution {
  const record = modelObject(value, label)
  if (record.kind === 'constant') {
    requireKeys(record, ['kind', 'minutes'], label)
    return { kind: 'constant', minutes: minutes(record.minutes, label) }
  }
  if (record.kind === 'exponential') {
    requireKeys(record, ['kind', 'mean_minutes'], label)
    return { kind: 'exponential', mean_minutes: minutes(record.mean_minutes, label) }
  }
  throw new Error(`${label} debe usar una distribución constante o exponencial.`)
}

function readStation(value: unknown, index: number): SimulationRequest['stations'][number] {
  const label = `La estación ${index + 1}`
  const record = modelObject(value, label)
  requireKeys(record, stationKeys, label)
  const { id, name } = record
  if (typeof id !== 'string' || id.length < 1 || id.length > 64 || /[^A-Za-z0-9_-]/u.test(id)) {
    throw new Error(`El ID de la estación ${index + 1} debe tener de 1 a 64 letras ASCII, números, guiones o guiones bajos.`)
  }
  if (typeof name !== 'string') throw new Error(`El nombre de la estación ${index + 1} debe ser texto.`)
  const stationName = name.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '')
  if (!stationName || Array.from(stationName).length > 80 || stationName.includes('\u0000') || /\p{Surrogate}/u.test(stationName)) {
    throw new Error(`El nombre de la estación ${index + 1} debe tener de 1 a 80 caracteres válidos tras recortar los espacios.`)
  }
  return {
    id,
    name: stationName,
    capacity: numberInRange(record.capacity, `La capacidad de la estación ${index + 1}`, 1, limits.capacity, true),
    service: readDistribution(record.service, `El tiempo de servicio de la estación ${index + 1}`),
  }
}

function readModel(value: unknown): SimulationRequest {
  const model = modelObject(value, 'El modelo')
  requireKeys(model, configKeys, 'El modelo')
  if (model.schema_version !== 1) {
    throw new Error('La versión del modelo no es compatible. Usa un archivo con schema_version igual a 1.')
  }
  const horizon = minutes(model.horizon_minutes, 'El horizonte')
  const seed = numberInRange(model.seed, 'La semilla', 0, limits.seed, true)
  const replications = numberInRange(model.replications, 'El número de réplicas', 1, limits.replications, true)

  const arrivals = modelObject(model.arrivals, 'La configuración de llegadas')
  requireKeys(arrivals, arrivalKeys, 'La configuración de llegadas')
  const interval = arrivals.interval === null ? null : readDistribution(arrivals.interval, 'El intervalo de llegada')
  const arrivalLimit = numberInRange(arrivals.limit, 'El límite de llegadas', 0, limits.arrivalLimit, true)

  if (!Array.isArray(model.stations) || model.stations.length < 1 || model.stations.length > limits.stations) {
    throw new Error(`El modelo debe incluir una lista de 1 a ${limits.stations} estaciones.`)
  }
  const stations = model.stations.map(readStation)
  if (new Set(stations.map(({ id }) => id)).size !== stations.length) {
    throw new Error('Hay un ID de estación repetido. Asigna un ID distinto a cada estación.')
  }
  if (interval !== null && arrivalLimit * stations.length * replications > limits.visits) {
    throw new Error('Reduce las llegadas, las estaciones o las réplicas para respetar el máximo de 100 000 visitas previstas.')
  }
  return {
    schema_version: 1,
    horizon_minutes: horizon,
    seed,
    replications,
    arrivals: { interval, limit: arrivalLimit },
    stations,
  }
}

function rejectNonIntegerTokens(source: string) {
  // JSON.parse represents both 1 and 1.0 as a number. The API distinguishes their JSON types.
  const property = /("(?:[^"\\]|\\[\s\S])*")\s*(?::\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?))?/gu
  for (const [, key, value] of source.matchAll(property)) {
    if (!key || !value || !/[.eE]/u.test(value)) continue
    const name: unknown = JSON.parse(key)
    if (typeof name === 'string' && integerFields.has(name)) {
      throw new Error(`Escribe el campo «${name}» como un entero JSON sin decimales ni exponente.`)
    }
  }
}

export function parseModelFile(contents: string): SimulationRequest {
  if (contents.length > modelFileBytesLimit || new TextEncoder().encode(contents).byteLength > modelFileBytesLimit) {
    throw new Error('El archivo supera 64 KiB. Elige un archivo de modelo más pequeño.')
  }
  const source = contents.replace(/^\uFEFF/u, '')
  if (!source.trim()) throw new Error('El archivo está vacío. Elige un archivo con la configuración del modelo.')

  let value: unknown
  try {
    value = JSON.parse(source)
  } catch (error) {
    throw new Error('El archivo no contiene un JSON válido. Corrige el archivo o elige otro.', { cause: error })
  }
  const config = readModel(value)
  rejectNonIntegerTokens(source)
  return config
}

export function downloadModelFile(config: SimulationRequest, name: string) {
  const model = readModel(config)
  const slug = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+/u, '').slice(0, 64).replace(/-+$/u, '')
  const file = new Blob([JSON.stringify(model, null, 2), '\n'], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `flowlab-${slug || `modelo-semilla-${model.seed}`}.json`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}
