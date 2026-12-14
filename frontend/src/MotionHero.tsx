import { RouteLink } from './navigation'
import './motion-hero.css'

const gear = Array.from({ length: 40 }, (_, i) => {
  const angle = i * Math.PI / 20
  const radius = i % 4 < 2 ? 87 : 68
  return `${i ? 'L' : 'M'}${136 + radius * Math.cos(angle)} ${125 + radius * Math.sin(angle)}`
}).join('') + 'Z'

function ParcelMark() {
  return (
    <g><path d="M199 350V264H312V350Z" fill="#ff936c" />
    <path d="M241 265V299L255 289L269 299V265" fill="#f8f7f2"/>
    <path d="M215 336H239M215 326H227" fill="none" />
    </g>
  )
}

export function EmptyFlow() {
  return <svg width="98" height="54" viewBox="100 226 310 170" aria-hidden="true">
    <g stroke="#17243f" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" fill="none">
      <path d="M123 288h44m-20 30h20m186-27h35m-14-15 16 15-16 15" />
      <ParcelMark />
      <path d="M140 353h230" />
      {[165,210,255,300,345].map(x => <circle key={x} cx={x} cy="374" r="12" fill="#ffd54a"/>)}
    </g>
  </svg>
}

export function MotionArt() {
  return (
    <svg className="motion-art" viewBox="0 0 645 540" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <g stroke="#17243f" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
    <g fill="#f8f7f2"><path d="M122 300V173L233 98V155L347 86V160L454 95V300Z" />
    <path d="M127 210H162V247H127ZM187 210H222V247H187ZM247 210H282V247H247Z" fill="#4275ed"/>
    <path d="M466 82L468 41L490 49ZM514 75L532 28M549 97L589 70" fill="#ffd54a" />
    </g>
    <g className="motion-art__wheel"><path d={gear} fill="#ff936c" />
    <circle cx="136" cy="125" r="40" fill="#ffd54a" />
    </g>
    <path fill="#17243f" d="M292 291Q262 253 297 210Q277 153 333 125Q365 68 422 107Q473 118 469 175Q485 212 441 247L418 309Z"/>
    <path d="M297 280Q237 289 224 348L195 470H500L480 323Q469 285 404 270Z" fill="#a6c6ff"/>
    <path fill="#ffad79" d="M386 236V278C374 313 311 303 318 274L331 239C298 243 296 227 294 207L278 202L303 168L307 141L383 123L400 173Q425 155 430 181Q434 204 393 207Z"/>
    <path fill="#17243f" d="M396 185C369 179 358 148 363 134L390 127L407 160Z"/>
    <path d="M304 213Q317 221 327 211M300 167L315 163M335 239Q353 236 362 229M404 186L414 181" fill="none"/>
    <ellipse cx="309" cy="182" rx="2" ry="4" fill="#17243f"/>
    <path d="M289 137C292 53 420 21 446 127L449 148H260Q235 147 254 139Z" fill="#ffd54a"/>
    <path fill="#ffd54a" d="M347 115Q349 76 375 62Q393 55 398 76Q376 92 376 115" />
    <path d="M283 132H423M333 85Q312 97 309 114" fill="none"/>
    <path d="M251 362L264 319M453 350L432 313M280 297L281 355M410 285L419 355" fill="none"/>
    <g fill="#f8f7f2"><path d="M254 270H216L199 300L182 270H52Q25 270 25 295V362H254Z" fill="#17243f"/>
    <path d="M31 349L58 281H209L183 349Z" fill="#f8f7f2" />
    <path d="M72 295H147M67 309H119M61 323H134" fill="none" />
    </g>
    <path d="M463 352C499 346 542 309 558 248L519 244Q486 291 461 292" fill="#a6c6ff"/>
    <path d="M516 249Q505 221 517 194Q521 185 532 212L556 165Q569 149 571 173L562 209Q595 209 570 247L558 256Z" fill="#ffad79"/>
    <path d="M533 209L539 218M564 211L556 225M579 188L599 181M579 157L590 142M545 158L538 140" fill="none"/>
    <rect x="20" y="352" width="600" height="69" fill="#f8f7f2" rx="34.5" />
    <g fill="#17243f">
          {Array.from({ length: 11 }, (_, i) => (
            <g key={i} transform={`translate(${55 + 53 * i} 387)`}>
              <circle r="18" />
              <circle r="6" fill="#ffd54a" />
            </g>
          ))}
        </g>
    <path d="M68 421V492H92V421M546 421V492H570V421" fill="#17243f"/>
    <path d="M29 495H615"/>
    <g className="motion-art__parcel"><ParcelMark /></g>
    <g className="motion-art__dispatch"><path d="M463 351V285H602V351Z" fill="#ff936c" />
    <path d="M516 286V314L532 304L548 314V286" fill="#f8f7f2"/>
    <path d="M565 343V320L556 329M565 320L574 329" fill="none" />
    </g>
    <path d="M61 198L28 185M55 220L24 231M73 249L63 259M368 325H395L387 317M395 325L387 333" fill="none"/>
    </g></svg>
  )
}

export function MotionHero({ navigate, showcase = false }: { showcase?: boolean; navigate: (path: string) => void }) {
  return (
    <section className="motion-hero">
      <div className="motion-hero__stage">
        <div>
          <h1>¿Dónde se frena tu operación?</h1>
          <p>Simula el recorrido de personas, pedidos o trámites. Prueba cambios de capacidad y descubre dónde se acumula el trabajo.</p>
          <div className="motion-hero__actions">
            {showcase ? <>
              <RouteLink href="/?sustentar=2" navigate={navigate}>Ver propuesta de IA</RouteLink>
              <RouteLink href="/demo?presentar=cola" navigate={navigate}>Ir directo a la cola</RouteLink>
            </> : <><a href="#laboratorio">Probar un ejemplo</a>
            <RouteLink href="/modelo" navigate={navigate}>Abrir el editor</RouteLink></>}
          </div>
        </div>
        <MotionArt />
      </div>
    </section>
  )
}
