import { useState } from 'react'
import './industry-scene.css'

// The same top, left and right faces apply to every object, at a 2:1 projection.
const faces = {
  white: ['#fff', '#d5e7ff', '#93b4fa'],
  gold: ['#fff09a', '#ffd54a', '#e59928'],
  coral: ['#ffc9ab', '#ff936c', '#ed6746'],
  blue: ['#739eff', '#4275ed', '#2859c8'],
  ink: ['#465980', '#253964', '#17243f'],
  aqua: ['#b9faf9', '#79e3ea', '#409ab8'],
}

type Paint = keyof typeof faces

function prism(x: number, y: number, z: number, w: number, d: number, h: number, color: Paint = 'white') {
  const [top, left, right] = faces[color]
  const t = y - z - h
  return <g>
    <path fill={left} d={`M${x-d} ${t+d/2}l${w} ${w/2}v${h}l-${w} -${w/2}Z`} />
    <path fill={right} d={`M${x+w-d} ${t+(d+w)/2}l${d} -${d/2}v${h}l-${d} ${d/2}Z`} />
    <path fill={top} d={`M${x} ${t}l${w} ${w/2} -${d} ${d/2} -${w} -${w/2}Z`} />
  </g>
}

function Parcel() {
  return <>
    {prism(0,0,0,29,29,31,'gold')}
    {prism(12,6,31,5,29,1)}
    <path d="M-24 -7l8 4v-6l-8 -4Z" fill="#fff" />
  </>
}

function Rack({ files = false }: { files?: boolean }) {
  return <>
    {[0,1,2].map(i => <g key={i} transform={`translate(-45 ${42-39*i})`}>
      {prism(0,0,0,95,38,6,'blue')}
      {files ? Array.from({length: 6}, (_, k) => <g key={k} transform={`translate(${15*k} ${15*k/2-4})`}>
        {prism(0,0,0,13,30,31,k%2 ? 'white' : 'coral')}
        <circle cx="6" cy="-18" r="2" fill="#17243f" />
      </g>) : [0,1,2].map(k => <g key={k} transform={`translate(${31*k} ${31*k/2-3})`}><Parcel /></g>)}
    </g>)}
    {prism(-81,60,30,5,5,119,'ink')}
    {prism(10,105.5,30,5,5,119,'ink')}
  </>
}

function Machine() {
  return <>
    {prism(0,22,30,88,88,30,'blue')}
    {prism(0,22,60,88,88,10)}
    {prism(-10,27,70,12,58,58,'ink')}
    {prism(12,28,70,54,54,28,'gold')}
    {prism(0,22,128,88,88,19)}
    {prism(0,43,147,46,46,14,'blue')}
    {[0,1,2,3].map(i => <g key={i}>{prism(-76+i*12,75+i*6,138,7,1,4,'ink')}</g>)}
    {prism(69,63,147,7,7,19,'ink')}
    {prism(69,63,166,7,7,7,'coral')}
    {prism(-21,84,30,32,15,38,'blue')}
    {prism(-22,94,44,26,7,20,'ink')}
    {prism(-25,96,51,18,4,7,'aqua')}
  </>
}

function Pallet() {
  return <>
    {prism(0,32,30,82,84,10,'ink')}
    {prism(0,32,40,82,84,5)}
    {[0,1].map(i => <g key={i} transform={`translate(0 ${-8-i*32})`}>
      <Parcel /><g transform="translate(37 18.5)"><Parcel /></g>
      <g transform="translate(-37 18.5)"><Parcel /></g><g transform="translate(0 37)"><Parcel /></g>
    </g>)}
    {prism(0,32,109,73,73,6,'gold')}
    {prism(11,37.5,115,6,73,1)}
    {prism(55,59.5,115,6,73,1)}
  </>
}

function Person({ coat = 'coral' }: { coat?: Paint }) {
  return <g strokeWidth="2">
    <path d="M-8 0v-40h16V0" fill="none" strokeWidth="11" />
    <path d="M-18 -32v-25q0 -16 18 -16t18 16v25Z" fill={faces[coat][1]} />
    <path d="M-10 -33v-19m20 19v-19" />
    <circle cy="-80" r="14" fill="#ffc39b" />
    <path d="M-14 -77q-7 -20 15 -20 12 0 16 10H0v10Z" fill="#17243f" />
    <circle cx="8" cy="-80" r="1" />
  </g>
}

function Desk({ medical, packing }: { medical?: boolean; packing?: boolean }) {
  return <>
    <g transform="translate(20 18)"><Person coat={medical ? 'white' : 'coral'} /></g>
    {prism(-20,52,30,87,34,45,'blue')}
    {prism(-20,52,75,87,34,7)}
    {packing ? <g transform="translate(-18 -13)"><Parcel /></g> : <>
      {prism(-14,60,82,36,7,29,'ink')}
      {prism(-13,66,85,28,2,20,'aqua')}
    </>}
    {prism(23,78,82,20,20,4,'gold')}
    {medical && <path fill="#fff" d="M-16 12l9 4v9l9 4v9l-9 -4v9l-9 -4v-9l-9 -4v-9l9 4Z" />}
  </>
}

function Truck() {
  return <>
    {prism(-25,22,42,114,64,16,'ink')}
    {prism(-25,22,58,78,64,72)}
    {prism(53,61,58,36,64,50,'coral')}
    {prism(55,63,77,34,62,23,'ink')}
    {prism(75,80,67,14,62,11,'coral')}
    <path d="M-75 -37l44 22m-16 -21l16 21 -16 4" fill="none" stroke="#2859c8" strokeWidth="7" />
    {[-68,5].map(x => <g key={x} transform={`translate(${x} ${x/2+54}) skewY(26.565)`}>
      <circle r="14" fill="#17243f"/><circle r="6" fill="#e5eeff"/>
    </g>)}
  </>
}

function Screen({ checked }: { checked: boolean }) {
  return <>
    {prism(0,45,30,48,52,7,'ink')}
    {prism(0,61,37,15,20,31,'blue')}
    {prism(-36,43,57,100,16,79,'ink')}
    {prism(-38,51,61,91,6,69,'aqua')}
    <g transform="translate(1 -67) skewY(26.565)" fill="none" strokeWidth="8">
      {checked ? <path d="M-24 -1l17 18 29 -35"/> : <path d="M-27 -10h54m-54 20h37"/>}
    </g>
  </>
}

const explanations = [
  'La materia prima pasa por máquinas de ensamble hasta convertirse en producto terminado.',
  'Los pedidos salen del almacén, pasan por empaque y se despachan en un camión.',
  'Cada cliente pasa del registro a la atención y finalmente al pago.',
  'Cada expediente pasa del ingreso a la revisión y después al archivo.',
  'Cada paciente pasa de recepción a consulta y luego recibe el alta.',
]

function Station({ sector, stage }: { sector: number; stage: number }) {
  if (stage === 0) {
    if (sector <= 1) return <Rack />
    if (sector === 3) return <Screen checked={false} />
    return <><Desk /><g transform="translate(-54 69) scale(.9)"><Person coat="gold" /></g></>
  }
  if (stage === 1) return sector === 0 ? <Machine /> : <Desk medical={sector === 4} packing={sector === 1} />
  if (sector === 0) return <Pallet />
  if (sector === 1) return <Truck />
  if (sector === 3) return <Rack files />
  return <><Screen checked={sector === 4} /><g transform="translate(-56 62)"><Person coat="blue" /></g></>
}

function Connector({ sector }: { sector: number }) {
  return <>
    <path fill="#93b4fa" d="M0 0l57 -28h119l-57 28v10H0Z" />
    <path fill="#17243f" d="M0 0h119v12H0Z" />
    {[10,30,50,70,90,110].map(x => <circle key={x} cx={x} cy="6" r="3" fill="#e5eeff" />)}
    <g className="iso-entity">
      {sector <= 1 ? <g transform="translate(84 -24)"><Parcel /></g>
        : sector === 3 ? prism(86,-26,0,25,32,8) : <g transform="translate(84 -14) scale(.65)"><Person coat="gold" /></g>}
    </g>
  </>
}

type SceneProps = { sector: number; capacity: number; active?: number }

export function IndustryScene({ sector, capacity, active }: SceneProps) {
  return <svg className="industry-scene" viewBox="0 0 1100 306" stroke="#17243f" strokeWidth="1.65" strokeLinejoin="round"
    role="img" aria-label={`Esquema conceptual. ${explanations[sector]} Etapa central con ${capacity === 1 ? 'un puesto' : capacity+' puestos'}.`}>
    <g key={`${sector}-${capacity}-${active}`}>
      {[0,1].map(i => <g key={i} transform={`translate(${282+362*i} 185)`}><Connector sector={sector}/></g>)}
    </g>
    {[0,1,2].map(i => {
      const count = i === 1 ? capacity : 1
      return <g key={i} transform={`translate(${188+362*i} 135)`}>
        <path d="M0 0l142 71 -142 71 -142 -71Z" fill="#17243f" opacity=".18" />
        <g className="iso-island" data-active={active === i}>
          {prism(0,0,0,135,135,12,'ink')}
          {prism(0,0,12,135,135,9,active === i ? 'gold' : 'blue')}
          {prism(0,0,21,135,135,8)}
          {Array.from({ length: count }, (_, j) => {
            const x = (j-(count-1)/2)*125/count
            const scale = count === 1 ? 1 : count === 2 ? .65 : .46
            return <g key={j} transform={`translate(${x} ${x/2+36*(1-scale)}) scale(${scale})`}>
              <Station sector={sector} stage={i}/>
            </g>
          })}
        </g>
      </g>
    })}
  </svg>
}

const steps = [
  ['Entrada','Define qué llega al sistema y con qué frecuencia. Puede ser una pieza, un pedido o una persona.'],
  ['Proceso','Conecta las actividades en orden. Fija la duración de cada una y sus puestos disponibles. Si todos están ocupados, se forma una cola.'],
  ['Salida','Ejecuta la simulación y compara cuántos recorridos terminan, cuántos quedan pendientes y cuánto se espera.'],
] as const

export function ModelWalkthrough() {
  const [stage, setStage] = useState(0)
  return <section id="recorrido" className="iso-guide" aria-labelledby="iso-title" tabIndex={-1}>
    <div>
      <h2 id="iso-title">Construye tu proceso por etapas</h2>
      <p>Elige una etapa para seguir el recorrido de una pieza.</p>
      <IndustryScene sector={0} capacity={1} active={stage} />
      <div className="iso-steps" role="group" aria-label="Etapas del modelo">
        {steps.map(([label], i) => <button type="button" key={label} aria-pressed={i === stage}
          onClick={() => setStage(i)}>{label}</button>)}
      </div>
      <p role="status">{steps[stage]?.[1]}</p>
    </div>
  </section>
}
