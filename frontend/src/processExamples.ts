import type { ProcessExample } from './clinicDemo'

export const sectors = [
  { name: 'Manufactura', question: '¿Cuántas piezas pasan el control final?', stations: ['Corte', 'Ensamble', 'Control'], times: [3, 9, 5] },
  { name: 'Logística', question: '¿Cuántos pedidos salen del almacén?', stations: ['Preparación', 'Empaque', 'Despacho'], times: [4, 10, 3] },
  { name: 'Servicios', question: '¿Cuántos clientes terminan el trámite?', stations: ['Registro', 'Atención', 'Pago'], times: [2, 7, 3] },
  { name: 'Administración', question: '¿Cuántos expedientes se archivan?', stations: ['Ingreso', 'Revisión', 'Archivo'], times: [3, 12, 2] },
  { name: 'Salud', question: '¿Cuántos pacientes reciben el alta?', stations: ['Recepción', 'Consulta', 'Alta'], times: [4, 8, 3] },
] as const

export type Sector = typeof sectors[number]

export function processExample(sector: Sector, interval: number, capacity: number): ProcessExample {
  return {
    name: `${sector.name} · ${sector.stations[1]}`,
    stationId: 'etapa-2',
    config: {
      schema_version: 1, horizon_minutes: 120, seed: 42, replications: 1,
      arrivals: { interval: { kind: 'constant', minutes: interval }, limit: 40 },
      stations: sector.stations.map((name, index) => ({
        id: `etapa-${index + 1}`, name, capacity: index === 1 ? capacity : index === 0 ? 2 : 1,
        service: { kind: 'constant', minutes: sector.times[index]! },
      })),
    },
  }
}
