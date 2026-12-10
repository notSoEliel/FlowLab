import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadModelFile, modelFileBytesLimit, parseModelFile } from './modelExchange'
import { exampleModel, limits, toSimulationRequest } from './simulation'
import type { SimulationRequest } from './simulation'

const clinic = toSimulationRequest(exampleModel())
const stochastic: SimulationRequest = {
  schema_version: 1,
  horizon_minutes: 72.375,
  seed: limits.seed,
  replications: 7,
  arrivals: { interval: { kind: 'exponential', mean_minutes: 3.25 }, limit: 213 },
  stations: [
    { id: 'control_F1', name: 'Control de entrada', capacity: 2, service: { kind: 'constant', minutes: 0.001 } },
    { id: 'salida-02', name: 'Expedición', capacity: 1, service: { kind: 'exponential', mean_minutes: 4.7 } },
  ],
}

const station = stochastic.stations[0]!
const json = (value: unknown) => JSON.stringify(value)
const modelWithStation = (change: Record<string, unknown>) => ({ ...stochastic, stations: [{ ...station, ...change }] })

describe('leer un archivo de modelo v1', () => {
  it.each([['la clínica', clinic], ['un caso estocástico con réplicas', stochastic]] as const)(
    'conserva los parámetros y el orden en %s',
    (_, config) => {
      expect(parseModelFile(json(config))).toEqual(config)
    },
  )

  it('acepta una marca UTF-8 inicial y conserva el límite registrado con llegadas deshabilitadas', () => {
    const config = { ...clinic, replications: limits.replications, arrivals: { interval: null, limit: limits.arrivalLimit } }
    expect(parseModelFile('\uFEFF' + json(config))).toEqual(config)
  })

  it('acepta los límites numéricos inclusivos y los nombres Unicode del motor', () => {
    const name = '📦'.repeat(80)
    const config = {
      ...clinic,
      seed: 0,
      horizon_minutes: limits.durationMax,
      replications: 20,
      arrivals: { interval: { kind: 'constant', minutes: limits.durationMin }, limit: limits.arrivalLimit },
      stations: [{
        id: 'A'.repeat(64), name: '\u0085' + name + '\u00A0', capacity: limits.capacity,
        service: { kind: 'exponential', mean_minutes: limits.durationMax },
      }],
    }
    const model = parseModelFile(json(config))
    expect(model).toEqual({ ...config, stations: [expect.objectContaining({ ...config.stations[0], name })] })
  })

  it.each([
    ['un archivo vacío', ' \t\n', /vacío/],
    ['JSON incompleto', '{"schema_version":', /JSON válido/],
    ['otra versión', json({ ...clinic, schema_version: 2 }), /versión/],
    ['versión de tipo texto', json({ ...clinic, schema_version: '1' }), /versión/],
    ['raíz nula', 'null', /objeto JSON/],
    ['raíz en forma de lista', '[]', /objeto JSON/],
    ['un campo superior no reconocido', json({ ...clinic, result: {} }), /campos no reconocidos/],
    ['una clave de prototipo', json(clinic).replace(/^\{/u, '{"__proto__":{"seed":1},'), /campos no reconocidos/],
    ['una llegada no reconocida', json({ ...clinic, arrivals: { ...clinic.arrivals, enabled: true } }), /campos no reconocidos/],
    ['un campo requerido ausente', json({ ...clinic, seed: undefined }), /debe incluir.*seed/],
    ['una estación con datos adicionales', json(modelWithStation({ note: 'Autor' })), /campos no reconocidos/],
    ['un id repetido', json({ ...clinic, stations: [station, station] }), /ID de estación repetido/],
    ['un id con letras no ASCII', json(modelWithStation({ id: 'revisión' })), /ASCII/],
    ['un id con salto al final', json(modelWithStation({ id: 'valid\n' })), /ASCII/],
    ['un id de más de 64 caracteres', json(modelWithStation({ id: 'a'.repeat(65) })), /64/],
    ['un nombre vacío tras recorte', json(modelWithStation({ name: ' \n ' })), /nombre/],
    ['un nombre demasiado largo', json(modelWithStation({ name: 'á'.repeat(81) })), /80/],
    ['un nombre con sustituto Unicode aislado', json(modelWithStation({ name: '\ud800' })), /nombre/],
    ['un array de estaciones vacío', json({ ...clinic, stations: [] }), /1 a 12/],
    ['más de 12 estaciones', json({ ...clinic, stations: Array.from({ length: 13 }, () => station) }), /1 a 12/],
    ['un horizonte bajo el mínimo', json({ ...clinic, horizon_minutes: 0.0009 }), /horizonte/],
    ['un tiempo mayor al máximo', json(modelWithStation({ service: { kind: 'constant', minutes: 10080.01 } })), /servicio/],
    ['un tiempo no finito', json(clinic).replace('"horizon_minutes":120', '"horizon_minutes":1e999'), /horizonte/],
    ['una semilla de más de 32 bits', json({ ...clinic, seed: limits.seed + 1 }), /semilla/],
    ['una semilla fraccionaria', json({ ...clinic, seed: 0.25 }), /semilla/],
    ['una semilla negativa', json({ ...clinic, seed: -1 }), /semilla/],
    ['un número en forma de texto', json({ ...clinic, seed: '42' }), /semilla/],
    ['una capacidad booleana', json(modelWithStation({ capacity: true })), /capacidad/],
    ['una capacidad mayor al máximo', json(modelWithStation({ capacity: 65 })), /capacidad/],
    ['más de 32 réplicas', json({ ...clinic, replications: 33 }), /réplicas/],
    ['un límite no permitido con interval null', json({ ...clinic, arrivals: { interval: null, limit: 5001 } }), /límite de llegadas/],
    ['una distribución distinta', json(modelWithStation({ service: { kind: 'normal', mean_minutes: 1 } })), /distribución/],
    ['un discriminante incompatible con el parámetro', json(modelWithStation({ service: { kind: 'constant', mean_minutes: 1 } })), /minutes/],
    ['una distribución con parámetro propio y extra', json(modelWithStation({ service: { kind: 'constant', minutes: 1, mean_minutes: 2 } })), /campos no reconocidos/],
    ['visitas superiores al presupuesto', json({ ...clinic, replications: 32, arrivals: { ...clinic.arrivals, limit: 5000 } }), /visitas/],
  ])('rechaza %s', (_, contents, message) => {
    expect(() => parseModelFile(contents)).toThrow(message)
  })

  it.each([
    ['schema_version', '"schema_version":1', '"schema_version":1.0'],
    ['seed', '"seed":42', '"seed":42e0'],
    ['replications', '"replications":1', '"replications":10e-1'],
    ['limit', '"limit":40', '"limit":4e1'],
    ['capacity', '"capacity":2', '"c\\u0061pacity":2.00'],
  ])('rechaza una representación no entera de %s', (_, previous, next) => {
    expect(() => parseModelFile(json(clinic).replace(previous, next))).toThrow(/entero JSON/)
  })

  it('acepta exponentes en minutos y claves aparentes dentro de texto', () => {
    const input = json(modelWithStation({ name: 'Control "seed":42.0' })).replace('"horizon_minutes":72.375', '"horizon_minutes":72375e-3')
    expect(parseModelFile(input).stations[0]?.name).toBe('Control "seed":42.0')
  })

  it('mide el archivo en bytes UTF-8 y acepta el límite exacto', () => {
    const source = json(stochastic)
    const bytes = new TextEncoder().encode(source).byteLength
    const padded = source + ' '.repeat(modelFileBytesLimit - bytes)
    expect(parseModelFile(padded)).toEqual(stochastic)
    expect(padded.length + 1).toBeLessThanOrEqual(modelFileBytesLimit)
    expect(() => parseModelFile(padded + ' ')).toThrow(/64 KiB/)
    expect(() => parseModelFile('x'.repeat(modelFileBytesLimit + 1))).toThrow(/64 KiB/)
  })
})

describe('descargar un archivo de modelo', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it.each([
    ['../../Clínica Ágora /', 'flowlab-clinica-agora.json'],
    ['../📦', `flowlab-modelo-semilla-${limits.seed}.json`],
    ['a'.repeat(100), `flowlab-${'a'.repeat(64)}.json`],
  ])('produce JSON reversible con nombre seguro para %s', async (name, filename) => {
    vi.useFakeTimers()
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() }
    const append = vi.fn()
    vi.stubGlobal('document', { createElement: vi.fn(() => link), body: { append } })
    vi.stubGlobal('window', { setTimeout })
    const openUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:flowlab-test')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    downloadModelFile(stochastic, name)

    const [file] = openUrl.mock.calls[0] ?? []
    expect(file).toBeInstanceOf(Blob)
    if (!(file instanceof Blob)) throw new Error('La exportación debe crear un Blob.')
    expect(file.type).toBe('application/json;charset=utf-8')
    expect(parseModelFile(await file.text())).toEqual(stochastic)
    expect(link.download).toBe(filename)
    expect(link.href).toBe('blob:flowlab-test')
    expect(append).toHaveBeenCalledWith(link)
    expect(link.click).toHaveBeenCalledOnce()
    expect(link.remove).toHaveBeenCalledOnce()
    vi.runAllTimers()
    expect(revokeUrl).toHaveBeenCalledWith(link.href)
  })
})
