import type { ProcessExample } from './clinicDemo'
import type { Distribution } from './simulation'

export const sectors = [
  {
    name: 'Manufactura',
    question: '¿Dónde se acumulan las piezas si aceleras el ensamble?',
    stations: ['Corte', 'Ensamble', 'Control'],
    times: [3, 10, 7],
    interval: 4,
    horizon: 120,
    goal: 15,
    unit: 'piezas',
    focus: 'Cambio de restricción',
  },
  {
    name: 'Logística',
    question: '¿Cuántos operarios hacen falta en hora pico?',
    stations: ['Preparación', 'Empaque', 'Despacho'],
    times: [2, 10, 2],
    interval: 3,
    horizon: 120,
    goal: 25,
    unit: 'pedidos',
    focus: 'Demanda y capacidad',
  },
  {
    name: 'Servicios',
    question: '¿Por qué hay fila si en promedio alcanza el tiempo?',
    stations: ['Registro', 'Atención', 'Pago'],
    times: [1, 5, 1],
    interval: 6,
    horizon: 180,
    goal: 5,
    unit: 'clientes',
    focus: 'Variabilidad',
  },
  {
    name: 'Administración',
    question: '¿Quedarán expedientes en cola al cerrar?',
    stations: ['Ingreso', 'Revisión', 'Archivo'],
    times: [2, 14, 2],
    interval: 5,
    horizon: 480,
    goal: 90,
    unit: 'expedientes',
    focus: 'Trabajo pendiente',
  },
  {
    name: 'Salud',
    question: '¿Hace falta un tercer consultorio?',
    stations: ['Recepción', 'Consulta', 'Alta'],
    times: [4, 8, 3],
    interval: 6,
    horizon: 120,
    goal: 18,
    unit: 'altas',
    focus: 'Rendimientos decrecientes',
  },
] as const

export type Sector = (typeof sectors)[number]
export type Conditions = {
  interval: number
  horizon: number
  times: readonly number[]
  randomArrivals: boolean
  randomService: boolean
}

export const capacities = [1, 2, 3] as const
export const patterns = [
  { randomArrivals: false, randomService: false, label: 'Todo fijo' },
  { randomArrivals: true, randomService: false, label: 'Solo llegadas' },
  { randomArrivals: false, randomService: true, label: 'Solo atención' },
  { randomArrivals: true, randomService: true, label: 'Ambas' },
]

export function defaults(sector: Sector): Conditions {
  const variable = sector.name === 'Servicios'
  return {
    interval: sector.interval,
    horizon: sector.horizon,
    times: sector.times,
    randomArrivals: variable,
    randomService: variable,
  }
}

function distribution(minutes: number, variable: boolean): Distribution {
  return variable ? { kind: 'exponential', mean_minutes: minutes } : { kind: 'constant', minutes }
}

export function processExample(
  sector: Sector,
  interval: number,
  capacity: number,
  settings: Conditions = defaults(sector),
): ProcessExample {
  const { horizon, times, randomArrivals, randomService } = settings
  return {
    name: sector.name + ' · ' + sector.stations[1],
    stationId: 'etapa-2',
    config: {
      schema_version: 1,
      horizon_minutes: horizon,
      seed: 42,
      replications: randomArrivals || randomService ? 24 : 1,
      arrivals: { interval: distribution(interval, randomArrivals), limit: sector.name === 'Salud' ? 40 : 500 },
      stations: sector.stations.map((name, index) => ({
        id: 'etapa-' + (index + 1),
        name,
        capacity: index === 1 ? capacity : index === 0 ? 2 : 1,
        service: distribution(times[index]!, index === 1 && randomService),
      })),
    },
  }
}
