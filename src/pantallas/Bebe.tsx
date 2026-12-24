import { Cargador } from '../componentes/Logo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Member } from '../lib/supabase'
import {
  actualizar, borrar, cargar, conPendientes, cuando, dia, edad, kilos, escuchar, etiqueta, hace, hora,
  nuevo, proxima, queFue, vaciarCola,
  type BabyEvent, type Cambio, type Person,
} from '../lib/bebe'
import { mensajes } from '../lib/animo'
import Hoja from '../componentes/Hoja'
import { IcoBalanza, IcoBiberon, IcoLuna, IcoPanal } from '../componentes/Iconos'
import Resumen from './Resumen'
import Crece from './Crece'
import { useCrece } from '../lib/crece'

export type Panel = 'comer' | 'panal' | 'sueno' | 'peso'
type Props = { member: Member; bebe: Person; mama: string; panelInicial?: Panel | 'crece' | null; onPanelAbierto?: () => void }

const ML_BIBERON = 'casa.ml.formula'
const leer = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const escribir = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* sin almacenamiento: se usa el valor de esta sesión */
  }
}
const leerNum = (k: string, def: number) => Number(leer(k)) || def
const limitar = (ml: number) => Math.min(400, Math.max(5, ml))
const haceTexto = (iso: string, ahora: number) => {
  const h = hace(iso, ahora)
  return h === 'Ahora' ? 'ahora mismo' : `hace ${h}`
}
const TITULOS: Record<Panel, string> = { comer: 'Biberón', panal: 'Pañal', sueno: 'Sueño', peso: 'Peso' }

function PasoMl({ etiqueta: et, valor, onCambio, nombre }: { etiqueta: string; valor: number; onCambio: (d: number) => void; nombre: string }) {
  return (
    <div className="paso-ml">
      <button aria-label={`Cinco mililitros menos ${nombre}`} onClick={() => onCambio(-5)}>−</button>
      <div className="valor" aria-live="polite">
        <span>{et}</span>
        <b>
          {valor} <small>ml</small>
        </b>
      </div>
      <button aria-label={`Cinco mililitros más ${nombre}`} onClick={() => onCambio(5)}>+</button>
    </div>
  )
}

/** Corrige los ml de una toma ya apuntada. Se guarda solo al dejar de tocar (o al cerrar). */
function EditorMl({ ml, onGuardar }: { ml: number; onGuardar: (ml: number) => void }) {
  const [borrador, setBorrador] = useState<number | null>(null)
  const pendiente = useRef<number | null>(null)
  const guardar = useRef(onGuardar)
  useEffect(() => {
    guardar.current = onGuardar
  })
  const soltar = useCallback(() => {
    if (pendiente.current === null) return
    const v = pendiente.current
    pendiente.current = null
    guardar.current(v)
    setBorrador(null)
  }, [])
  useEffect(() => {
    if (borrador === null) return
    const t = setTimeout(soltar, 600)
    return () => clearTimeout(t)
  }, [borrador, soltar])
  useEffect(() => soltar, [soltar])
  const valor = borrador ?? ml
  return (
    <PasoMl
      etiqueta="Tomó"
      valor={valor}
      nombre="en esta toma"
      onCambio={(d) => {
        const v = limitar(valor + d)
        pendiente.current = v
        setBorrador(v)
      }}
    />
  )
}

export default function Bebe({ member, bebe, mama, panelInicial, onPanelAbierto }: Props) {
  const [servidor, setServidor] = useState<BabyEvent[]>([])
  const [cargado, setCargado] = useState(false)
  const [ver, setVer] = useState(0)
  const crece = useCrece(bebe)
  const [ahora, setAhora] = useState(Date.now())
  const [vista, setVista] = useState<'hoy' | 'crece' | 'pediatra'>('hoy')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [mlElegido, setMlElegido] = useState<number | null>(null)
  const [aviso, setAviso] = useState<BabyEvent | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [iMsg, setIMsg] = useState(0)
  const [sinRed, setSinRed] = useState(!navigator.onLine)
  const [gramos, setGramos] = useState('')

  // Si venimos de «Ahora» con un panel pedido, se abre.
  useEffect(() => {
    if (!panelInicial) return
    if (panelInicial === 'crece') setVista('crece')
    else {
      setVista('hoy')
      setPanel(panelInicial)
    }
    onPanelAbierto?.()
  }, [panelInicial, onPanelAbierto])

  const refrescar = useCallback(async () => {
    try {
      const quedan = await vaciarCola()
      setSinRed(!navigator.onLine || quedan > 0)
      setServidor(await cargar(bebe.id))
      setVer((v) => v + 1)
    } finally {
      setCargado(true)
    }
  }, [bebe.id])

  useEffect(() => {
    void refrescar()
    const parar = escuchar(bebe.id, () => void refrescar())
    const online = () => void refrescar()
    const offline = () => setSinRed(true)
    const visible = () => document.visibilityState === 'visible' && void refrescar()
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', visible)
    return () => {
      parar()
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [bebe.id, refrescar])

  // Lo del servidor con lo pendiente de subir aplicado encima.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const eventos = useMemo(() => conPendientes(servidor), [servidor, ver])

  const tomas = eventos.filter((e) => e.kind === 'toma')
  const ultimaToma = tomas[0]
  // El biberón parte de lo que tomó la última vez, en cualquiera de los dos móviles.
  const ml = mlElegido ?? tomas.find((e) => e.ml)?.ml ?? leerNum(ML_BIBERON, 60)
  const habituales = [...new Set(tomas.slice(0, 12).flatMap((e) => (e.ml ? [e.ml] : [])))].slice(0, 4).sort((a, b) => a - b)
  const sueno = eventos.find((e) => e.kind === 'dormido' || e.kind === 'despierto')
  const dormido = sueno?.kind === 'dormido'
  const prox = proxima(tomas, ahora)
  const h24 = eventos.filter((e) => ahora - new Date(e.at).getTime() < 86400_000)
  const nTomas = h24.filter((e) => e.kind === 'toma').length
  const nPanales = h24.filter((e) => e.kind === 'panal').length
  const mlTomados = h24.reduce((a, e) => a + (e.kind === 'toma' ? (e.ml ?? 0) : 0), 0)
  const esMama = member.rol === 'mama'
  const hoyDia = dia(ahora)
  const panalesHoy = eventos.filter((e) => e.kind === 'panal' && dia(e.at) === hoyDia)
  const pipisHoy = panalesHoy.filter((e) => e.panal !== 'caca').length
  const cacasHoy = panalesHoy.filter((e) => e.panal !== 'pipi').length
  const ultimaCaca = eventos.find((e) => e.kind === 'panal' && e.panal !== 'pipi')
  const pesos = eventos.filter((e) => e.kind === 'peso')

  useEffect(() => {
    const tic = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(tic)
  }, [])

  // El aviso de "apuntado" se va solo a los 20 s.
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 20_000)
    return () => clearTimeout(t)
  }, [aviso])

  const lista = mensajes({ esMama, mama, bebe: bebe.name, birthAt: bebe.birth_at, eventos, ahora })
  const msg = lista[iMsg % lista.length]

  const base = { household_id: member.household_id, person_id: bebe.id, created_by: member.user_id }
  const sincronizar = () => {
    setVer((v) => v + 1)
    setAhora(Date.now())
    navigator.vibrate?.(15)
  }

  const cerrarPanel = useCallback(() => {
    setPanel(null)
    setMlElegido(null)
  }, [])

  function apuntar(datos: Partial<BabyEvent> & { kind: BabyEvent['kind'] }) {
    const e = nuevo(base, datos)
    sincronizar()
    cerrarPanel()
    setAviso(e)
    return e
  }

  function cambiar(e: BabyEvent, patch: Cambio) {
    actualizar(e.id, patch)
    sincronizar()
    setAviso((a) => (a?.id === e.id ? { ...a, ...patch } : a))
  }

  function quitar(e: BabyEvent) {
    borrar(e.id)
    sincronizar()
    setAviso(null)
    setAbierto(null)
    setConfirmar(false)
  }

  function mover(e: BabyEvent, min: number) {
    const at = new Date(new Date(e.at).getTime() + min * 60000).toISOString()
    const patch: Cambio = { at }
    if (e.ended_at) patch.ended_at = new Date(new Date(e.ended_at).getTime() + min * 60000).toISOString()
    cambiar(e, patch)
  }

  /** Pone la hora HH:MM (Canarias) más cercana a la actual: pasar de 00:10 a 23:50 es la noche anterior. */
  function ponerHora(e: BabyEvent, hhmm: string) {
    const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
    let d = min(hhmm) - min(hora(e.at))
    if (d > 720) d -= 1440
    if (d < -720) d += 1440
    if (d) mover(e, d)
  }

  function apuntarBiberon() {
    escribir(ML_BIBERON, String(ml))
    apuntar({ kind: 'toma', side: 'bib', ml, metodo: 'biberon' })
  }

  return (
    <main className="pantalla" style={aviso ? { paddingBottom: 170 } : undefined}>
      <div className="cabecera apilada">
        <p className="ceja">{bebe.name}{bebe.birth_at ? ` · ${edad(bebe.birth_at, ahora)}` : ''}</p>
        <div className="segmentado" role="tablist" aria-label="Qué ver">
          <button role="tab" aria-selected={vista === 'hoy'} onClick={() => setVista('hoy')}>Hoy</button>
          <button role="tab" aria-selected={vista === 'crece'} onClick={() => setVista('crece')}>Crece</button>
          <button role="tab" aria-selected={vista === 'pediatra'} onClick={() => setVista('pediatra')}>Pediatra</button>
        </div>
      </div>
      {sinRed && vista !== 'crece' && <p className="sin-red" role="status">Sin conexión · se guarda en el móvil y se sube solo</p>}

      {vista === 'crece' ? (
        <Crece bebe={bebe} datos={crece} />
      ) : vista === 'pediatra' ? (
        <Resumen bebe={bebe} crece={crece} />
      ) : (
        <>
          <section className="estado-bebe" aria-label="Última toma">
            <span className="reloj">{ultimaToma ? hace(ultimaToma.at, ahora) : '—'}</span>
            <span className="que">
              {ultimaToma ? `desde la última toma · ${queFue(ultimaToma)} a las ${hora(ultimaToma.at)}` : 'Toca «Biberón» para apuntar la primera toma.'}
            </span>
            {prox && (
              <div className="pistas">
                <span>{Date.parse(prox) > ahora ? 'próxima, hacia las' : 'ya le toca, desde las'} {hora(prox)}</span>
              </div>
            )}
          </section>

          <div className="acciones-bebe">
            <button className="accion principal" onClick={() => setPanel('comer')}>
              <IcoBiberon size={26} />
              <span>
                <b>Biberón</b>
                <br />
                <small>{ultimaToma ? haceTexto(ultimaToma.at, ahora) : 'apunta la primera'}</small>
              </span>
            </button>
            <button className="accion" onClick={() => setPanel('panal')}>
              <IcoPanal />
              <span>
                <b>Pañal</b>
                <br />
                <small>{ultimaCaca ? `última caca ${haceTexto(ultimaCaca.at, ahora)}` : `${panalesHoy.length} hoy`}</small>
              </span>
            </button>
            <button className="accion" onClick={() => setPanel('sueno')}>
              <IcoLuna />
              <span>
                <b>Sueño</b>
                <br />
                <small>{sueno ? `${dormido ? 'duerme' : 'despierto'} · ${hace(sueno.at, ahora)}` : 'sin datos'}</small>
              </span>
            </button>
            <button className="accion" onClick={() => setPanel('peso')}>
              <IcoBalanza />
              <span>
                <b>Peso</b>
                <br />
                <small>{pesos[0]?.gramos ? `${kilos(pesos[0].gramos)} · ${cuando(pesos[0].at, ahora)}` : 'apuntar'}</small>
              </span>
            </button>
          </div>

          <section className="animo" aria-live="polite">
            <p>{msg.texto}</p>
            <button className="enlace" onClick={() => setIMsg((i) => i + 1)}>Otro mensaje</button>
          </section>

          <section className="registro-lista">
            <h2 className="ceja" style={{ paddingBottom: 4 }}>
              Últimas 24 h · {nTomas} {nTomas === 1 ? 'toma' : 'tomas'}{mlTomados > 0 && ` · ${mlTomados} ml`} · {nPanales} {nPanales === 1 ? 'pañal' : 'pañales'}
            </h2>
            <p className="nota" style={{ marginBottom: 6 }}>Toca un apunte para corregir la cantidad o la hora, o para borrarlo.</p>
            {!cargado && h24.length === 0 && <Cargador pantalla={false} />}
            {cargado && h24.length === 0 && <p className="nota">Aún no hay nada apuntado.</p>}
            {h24.map((e, i) => (
              <div key={e.id}>
                {dia(e.at) !== hoyDia && (i === 0 || dia(h24[i - 1].at) === hoyDia) && <h3 className="ceja separador-dia">Ayer</h3>}
                <button
                  className="registro"
                  aria-expanded={abierto === e.id}
                  onClick={() => {
                    setAbierto(abierto === e.id ? null : e.id)
                    setConfirmar(false)
                  }}
                >
                  <span className="t">{hora(e.at)}</span>
                  <span
                    className="p"
                    aria-hidden="true"
                    style={{
                      background: e.kind === 'toma' ? 'var(--tinta)' : e.kind === 'panal' ? 'var(--tinta-3)' : e.kind === 'peso' ? '#7FD6B0' : 'transparent',
                      border: e.kind === 'dormido' || e.kind === 'despierto' ? '1px solid var(--tinta-3)' : 'none',
                    }}
                  />
                  <span style={{ flexGrow: 1 }}>
                    {etiqueta(e)}
                  </span>
                </button>
                {abierto === e.id && (
                  <div className="editor">
                    {e.kind === 'toma' && e.ml !== null && <EditorMl ml={e.ml} onGuardar={(v) => cambiar(e, { ml: v })} />}
                    <span className="nota">Cambiar la hora</span>
                    <input
                      type="time"
                      className="hora-editor"
                      aria-label="Hora"
                      value={hora(e.at)}
                      onChange={(ev) => ev.target.value && ponerHora(e, ev.target.value)}
                    />
                    <button className="chip" onClick={() => mover(e, -5)}>−5 min</button>
                    <button className="chip" onClick={() => mover(e, 5)}>+5 min</button>
                    <span style={{ flexGrow: 1 }} />
                    {confirmar ? (
                      <button className="chip peligro" onClick={() => quitar(e)}>Sí, borrar</button>
                    ) : (
                      <button className="chip" onClick={() => setConfirmar(true)}>Borrar</button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
        </>
      )}

      {panel && (
        <Hoja titulo={TITULOS[panel]} onCerrar={cerrarPanel}>
          {panel === 'comer' && (
            <>
              <PasoMl etiqueta="Ha tomado" valor={ml} nombre="de biberón" onCambio={(d) => setMlElegido(limitar(ml + d))} />
              {habituales.length > 1 && (
                <div className="chips" role="group" aria-label="Cantidades recientes">
                  {habituales.map((v) => (
                    <button key={v} className={`chip${v === ml ? ' activo' : ''}`} aria-pressed={v === ml} onClick={() => setMlElegido(v)}>{v} ml</button>
                  ))}
                </div>
              )}
              <button className="boton senal grande" onClick={apuntarBiberon}>Apuntar {ml} ml</button>
            </>
          )}

          {panel === 'panal' && (
            <>
              <div className="tres">
                <button className="tecla alta" onClick={() => apuntar({ kind: 'panal', panal: 'pipi' })}>Pipí</button>
                <button className="tecla alta" onClick={() => apuntar({ kind: 'panal', panal: 'caca' })}>Caca</button>
                <button className="tecla alta" onClick={() => apuntar({ kind: 'panal', panal: 'ambos' })}>Las dos</button>
              </div>
              <p className="nota">
                Hoy: {pipisHoy} con pipí · {cacasHoy} con caca
                {ultimaCaca ? ` · última caca ${cuando(ultimaCaca.at, ahora)}` : ''}
              </p>
            </>
          )}

          {panel === 'sueno' && (
            <>
              <p className="nota">
                {sueno ? `${dormido ? 'Duerme' : 'Despierto'} desde las ${hora(sueno.at)} · ${hace(sueno.at, ahora)}` : 'Aún no hay sueño apuntado.'}
              </p>
              <button className="tecla alta senal" onClick={() => apuntar({ kind: dormido ? 'despierto' : 'dormido' })}>
                {dormido ? 'Se ha despertado' : 'Se ha dormido'}
              </button>
            </>
          )}

          {panel === 'peso' && (
            <form
              className="bloque"
              onSubmit={(ev) => {
                ev.preventDefault()
                const g = Math.round(Number(gramos.replace(',', '.')) * (gramos.includes(',') || gramos.includes('.') ? 1000 : 1))
                if (g >= 1000 && g <= 15000) {
                  apuntar({ kind: 'peso', gramos: g })
                  setGramos('')
                }
              }}
            >
              <label className="campo">
                <span className="etiqueta">Peso en gramos o en kilos</span>
                <input inputMode="decimal" placeholder="3250 g o 3,25 kg" value={gramos} onChange={(ev) => setGramos(ev.target.value)} />
              </label>
              <button className="boton senal grande" type="submit">Apuntar peso</button>
              {pesos.length > 0 && (
                <p className="nota">
                  Último: {kilos(pesos[0].gramos ?? 0)} · {cuando(pesos[0].at, ahora)}
                  {pesos[1] ? ` · ${(pesos[0].gramos ?? 0) - (pesos[1].gramos ?? 0) >= 0 ? '+' : ''}${(pesos[0].gramos ?? 0) - (pesos[1].gramos ?? 0)} g desde el anterior` : ''}
                </p>
              )}
            </form>
          )}
        </Hoja>
      )}

      {aviso && vista === 'hoy' && (
        <div className="hecho" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="check" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span style={{ flexGrow: 1 }}>
              <b>{etiqueta(aviso)}</b> · {hora(aviso.at)}
            </span>
            <button className="chip" aria-label="Cerrar" onClick={() => setAviso(null)}>✕</button>
          </div>
          <div className="chips">
            <span className="nota">¿Fue antes?</span>
            <button className="chip" onClick={() => mover(aviso, -5)}>−5</button>
            <button className="chip" onClick={() => mover(aviso, -15)}>−15</button>
            <button className="chip" onClick={() => mover(aviso, -30)}>−30</button>
            <span style={{ flexGrow: 1 }} />
            <button className="chip texto-senal" onClick={() => quitar(aviso)}>Deshacer</button>
          </div>
        </div>
      )}
    </main>
  )
}
