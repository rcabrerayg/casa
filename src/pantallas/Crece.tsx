import { useEffect, useRef, useState } from 'react'
import Hoja from '../componentes/Hoja'
import { Cargador } from '../componentes/Logo'
import { dia, type Person } from '../lib/bebe'
import { AREAS, ETAPAS, IDEAS } from '../lib/hitos'
import {
  baseHitos, contexto, cuandoCita, etapaActual, fechaTexto, HITOS, horaTexto, hoy, previstas, sumarDias, sumarMeses,
  type Cita, type Crece as Datos, type Prevista, type PrimeraVez,
} from '../lib/crece'

type Abierta = { tipo: 'hito'; k: string } | { tipo: 'cita'; p: Prevista | null } | { tipo: 'primera'; p: PrimeraVez | null } | { tipo: 'semanas' }

function HojaCita({ bebe, p, onGuardar, onBorrar }: { bebe: Person; p: Prevista | null; onGuardar: (c: Cita) => void; onBorrar: (c: Cita) => void }) {
  const c = p?.cita ?? null
  const delCalendario = !!p?.clave
  const [titulo, setTitulo] = useState(p?.titulo ?? '')
  const [fecha, setFecha] = useState(c?.fecha ?? '')
  const [hora, setHora] = useState(horaTexto(c?.hora ?? null))
  const [nota, setNota] = useState(c?.nota ?? '')
  const datos = (f: string, hecha: boolean): Cita => ({
    id: c?.id ?? crypto.randomUUID(), person_id: c ? c.person_id : bebe.id, clave: p?.clave ?? null, titulo: titulo.trim(), fecha: f, hora: hora || null, nota: nota.trim() || null, hecha,
  })
  return (
    <form
      className="bloque"
      onSubmit={(e) => {
        e.preventDefault()
        if (titulo.trim() && fecha) onGuardar(datos(fecha, !!c?.hecha && fecha <= hoy()))
      }}
    >
      {p?.detalle && <p className="nota">{p.detalle}</p>}
      {p && !c && <p className="nota">{cuandoCita(p)}. Cuando os den día, ponlo aquí.</p>}
      {!delCalendario && (
        <label className="campo">
          <span className="etiqueta">Qué es</span>
          <input value={titulo} maxLength={120} required placeholder="Pediatra, matrona…" onChange={(e) => setTitulo(e.target.value)} />
        </label>
      )}
      <div className="dos">
        <label className="campo">
          <span className="etiqueta">Día</span>
          <input type="date" value={fecha} required onChange={(e) => setFecha(e.target.value)} />
        </label>
        <label className="campo">
          <span className="etiqueta">Hora</span>
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </label>
      </div>
      <label className="campo">
        <span className="etiqueta">Nota (dónde, qué llevar)</span>
        <input value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} />
      </label>
      <button className="boton senal grande" type="submit">Guardar</button>
      <div className="chips">
        {p && !p.pasada && p.desde <= hoy() && <button type="button" className="chip" onClick={() => onGuardar(datos(fecha && fecha <= hoy() ? fecha : hoy(), true))}>Ya está hecha</button>}
        {c && <button type="button" className="chip peligro" onClick={() => onBorrar(c)}>{delCalendario ? 'Quitar la fecha' : 'Borrar'}</button>}
      </div>
      <p className="nota">Os aviso a los dos la tarde anterior, y nada más.</p>
    </form>
  )
}

function HojaPrimera({ p, usadas, onGuardar, onBorrar }: { p: PrimeraVez | null; usadas: string[]; onGuardar: (p: PrimeraVez) => void; onBorrar: (id: string) => void }) {
  const [texto, setTexto] = useState(p?.texto ?? '')
  const [fecha, setFecha] = useState(p?.fecha ?? hoy())
  const [confirmar, setConfirmar] = useState(false)
  const ideas = IDEAS.filter((i) => !usadas.some((u) => u.toLowerCase().startsWith(i.toLowerCase())))
  return (
    <form
      className="bloque"
      onSubmit={(e) => {
        e.preventDefault()
        if (texto.trim() && fecha) onGuardar({ id: p?.id ?? crypto.randomUUID(), texto: texto.trim(), fecha })
      }}
    >
      <label className="campo">
        <span className="etiqueta">Qué pasó</span>
        <textarea className="entrada alta" value={texto} maxLength={300} required rows={3} placeholder="Su primer baño, y el susto que nos dio" onChange={(e) => setTexto(e.target.value)} />
      </label>
      {!p && !texto && (
        <div className="tira" role="group" aria-label="Ideas">
          {ideas.map((i) => <button key={i} type="button" className="chip" onClick={() => setTexto(i)}>{i}</button>)}
        </div>
      )}
      <label className="campo">
        <span className="etiqueta">Cuándo</span>
        <input type="date" value={fecha} max={hoy()} required onChange={(e) => setFecha(e.target.value)} />
      </label>
      <button className="boton senal grande" type="submit">Guardar</button>
      {p && (
        <div className="chips">
          {confirmar ? (
            <button type="button" className="chip peligro" onClick={() => onBorrar(p.id)}>Sí, borrar</button>
          ) : (
            <button type="button" className="chip" onClick={() => setConfirmar(true)}>Borrar</button>
          )}
        </div>
      )}
    </form>
  )
}

export default function Crece({ bebe, datos }: { bebe: Person; datos: Datos }) {
  const nacio = bebe.birth_at ? dia(bebe.birth_at) : null
  const base = nacio ? baseHitos(nacio, datos.semanas) : null
  const actual = base ? etapaActual(base) : 0
  const [elegida, setElegida] = useState<number | null>(null)
  const [abierta, setAbierta] = useState<Abierta | null>(null)
  const [todas, setTodas] = useState(false)
  const tira = useRef<HTMLDivElement>(null)
  const n = elegida ?? actual
  const etapa = ETAPAS[n]
  const marca = (k: string) => datos.marcas.find((m) => m.clave === k)

  // La etapa elegida, siempre a la vista en la tira.
  useEffect(() => {
    const t = tira.current
    const b = t?.children[n] as HTMLElement | undefined
    if (t && b) t.scrollLeft = b.offsetLeft - t.offsetLeft - (t.clientWidth - b.clientWidth) / 2
  }, [n, datos.listo])

  const citas = previstas(nacio, datos.citas)
  const pendientes = citas.filter((c) => !c.pasada)
  const proxima = pendientes[0]
  const resto = pendientes.slice(1)
  const pasadas = citas.filter((c) => c.pasada).reverse()
  const corregida = !!nacio && base !== nacio
  const menorDe3 = !!nacio && hoy() < sumarMeses(nacio, 3)
  const cerrar = () => setAbierta(null)
  const hito = abierta?.tipo === 'hito' ? HITOS.get(abierta.k) : undefined

  if (!datos.listo && !datos.citas.length && !datos.marcas.length) return <Cargador pantalla={false} />

  const filaCita = (p: Prevista) => (
    <button key={p.id} className="fila-cita" onClick={() => setAbierta({ tipo: 'cita', p })}>
      <b>{p.titulo}</b>
      <small>{p.pasada ? fechaTexto(p.desde) : cuandoCita(p)}</small>
    </button>
  )

  return (
    <>
      {datos.error && <p className="sin-red" role="status">{datos.error}</p>}

      <section className="bloque" aria-labelledby="cr-citas">
        <h2 id="cr-citas" className="ceja">Citas</h2>
        {proxima ? (
          <button className="tarjeta" onClick={() => setAbierta({ tipo: 'cita', p: proxima })}>
            <span className="grande">{proxima.titulo}</span>
            <span className="detalle">{cuandoCita(proxima)}{proxima.cita?.nota ? ` · ${proxima.cita.nota}` : ''}</span>
            {!proxima.cita && <span className="enlace-senal">Poner día y hora</span>}
          </button>
        ) : (
          <p className="nota">No hay citas pendientes.</p>
        )}
        <div className="chips">
          <button className="chip" onClick={() => setAbierta({ tipo: 'cita', p: null })}>Añadir cita</button>
          {(resto.length > 0 || pasadas.length > 0) && (
            <button className="chip" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : 'Ver todas'}</button>
          )}
        </div>
        {todas && (
          <div className="lista-citas">
            {resto.map(filaCita)}
            {pasadas.length > 0 && <h3 className="ceja separador-dia">Ya pasaron</h3>}
            {pasadas.map(filaCita)}
            <p className="nota">Vacunas del calendario de Canarias de 2026. Las revisiones son orientativas: manda lo que os diga el centro de salud.</p>
          </div>
        )}
      </section>

      {base && (
        <section className="bloque seccion-crece" aria-labelledby="cr-hitos">
          <h2 id="cr-hitos" className="ceja">Lo que va aprendiendo</h2>
          <div className="tira" ref={tira} role="group" aria-label="Etapa">
            {ETAPAS.map((e, i) => (
              <button key={e.m} className={`chip${i === n ? ' activo' : ''}`} aria-pressed={i === n} onClick={() => setElegida(i)}>
                {e.corto}
                {i === actual && <span className="cuadro" aria-hidden="true" />}
                {i === actual && <span className="solo-lector"> (ahora)</span>}
              </button>
            ))}
          </div>
          <h3 className="titulo-etapa">{etapa.titulo}</h3>
          <p className="nota">{n > actual ? 'Esto viene más adelante. Si ya hace algo, márcalo.' : 'Toca lo que ya hace. Lo demás, a su ritmo.'}</p>
          {AREAS.map(([a, nombre]) => {
            const hs = etapa.hitos.filter((x) => x.a === a)
            if (!hs.length) return null
            return (
              <div key={a} className="grupo-hitos" role="group" aria-label={nombre}>
                <h4>{nombre}</h4>
                {hs.map((x) => {
                  const m = marca(x.k)
                  return (
                    <div key={x.k} className={`hito${m?.visto_el ? ' visto' : ''}`}>
                      <button className="hito-marca" aria-pressed={!!m?.visto_el} onClick={() => datos.marcar(x.k, { visto_el: m?.visto_el ? null : hoy() })}>
                        <span className="caja" aria-hidden="true">
                          {m?.visto_el && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                        </span>
                        <span>
                          {x.t}
                          {m?.visto_el && <small>Desde el {fechaTexto(m.visto_el)}</small>}
                          {m?.comentar && <small className="para-pediatra">Para el pediatra</small>}
                        </span>
                      </button>
                      <button className="hito-mas" aria-label={`Más sobre: ${x.t}`} onClick={() => setAbierta({ tipo: 'hito', k: x.k })}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
                      </button>
                    </div>
                  )
                })}
              </div>
            )
          })}
          <p className="nota">Si deja de hacer algo que ya hacía, o algo os preocupa, llamad al pediatra sin esperar a la revisión.</p>
          {menorDe3 && <p className="aviso">Antes de los 3 meses, 38 °C o más de fiebre es urgente: que lo vea un médico enseguida.</p>}
          {datos.semanas === null ? (
            <div className="aviso">
              ¿Nació a término o se adelantó? Cambia desde cuándo se cuentan los hitos.
              <div className="chips" style={{ marginTop: 10 }}>
                <button className="chip" onClick={() => datos.ponerSemanas(0)}>A término</button>
                <button className="chip" onClick={() => setAbierta({ tipo: 'semanas' })}>Se adelantó</button>
              </div>
            </div>
          ) : (
            <button className="enlace" onClick={() => setAbierta({ tipo: 'semanas' })}>
              {corregida ? `Contando ${datos.semanas} semanas de adelanto` : 'Contando desde que nació'} · cambiar
            </button>
          )}
        </section>
      )}

      <section className="bloque seccion-crece" aria-labelledby="cr-primeras">
        <h2 id="cr-primeras" className="ceja">Primeras veces</h2>
        {datos.primeras.length === 0 && <p className="animo-frase" style={{ margin: 0 }}>Aquí se queda lo que no queréis olvidar.</p>}
        {datos.primeras.map((p) => (
          <button key={p.id} className="recuerdo" onClick={() => setAbierta({ tipo: 'primera', p })}>
            <span>{p.texto}</span>
            <small>{fechaTexto(p.fecha)}</small>
          </button>
        ))}
        <button className="boton secundario" onClick={() => setAbierta({ tipo: 'primera', p: null })}>Añadir un recuerdo</button>
      </section>

      <details className="para-vosotros">
        <summary>Para vosotros</summary>
        <p>Cuidar también cansa. Si la tristeza o la angustia duran más de dos semanas, o pesan demasiado antes, contádselo a la matrona o a vuestro médico. Le pasa a mucha gente y tiene tratamiento.</p>
        <p>Si alguna vez aparecen ideas de haceros daño, hay ayuda a cualquier hora: <a href="tel:024">024</a>, y <a href="tel:112">112</a> si es urgente.</p>
      </details>

      {abierta?.tipo === 'hito' && hito && (
        <Hoja titulo={hito.t} onCerrar={cerrar}>
          <p className="nota">{contexto(hito.k)}</p>
          <label className="campo">
            <span className="etiqueta">Lo hace desde</span>
            <input type="date" max={hoy()} min={nacio ?? undefined} value={marca(hito.k)?.visto_el ?? ''} onChange={(e) => datos.marcar(hito.k, { visto_el: e.target.value || null })} />
          </label>
          <div className="chips">
            <button className="chip" onClick={() => datos.marcar(hito.k, { visto_el: hoy() })}>Hoy</button>
            <button className="chip" onClick={() => datos.marcar(hito.k, { visto_el: sumarDias(hoy(), -1) })}>Ayer</button>
            {marca(hito.k)?.visto_el && <button className="chip" onClick={() => datos.marcar(hito.k, { visto_el: null })}>Quitar</button>}
          </div>
          <label className="interruptor">
            <span>
              <b>Comentarlo con el pediatra</b>
              <small>Sale en «Pediatra» para la próxima visita</small>
            </span>
            <input type="checkbox" checked={!!marca(hito.k)?.comentar} onChange={(e) => datos.marcar(hito.k, { comentar: e.target.checked })} />
          </label>
        </Hoja>
      )}
      {abierta?.tipo === 'cita' && (
        <Hoja titulo={abierta.p?.titulo ?? 'Nueva cita'} onCerrar={cerrar}>
          <HojaCita bebe={bebe} p={abierta.p} onGuardar={(c) => { datos.guardarCita(c); cerrar() }} onBorrar={(c) => { datos.borrarCita(c); cerrar() }} />
        </Hoja>
      )}
      {abierta?.tipo === 'primera' && (
        <Hoja titulo={abierta.p ? 'Recuerdo' : 'Un recuerdo nuevo'} onCerrar={cerrar}>
          <HojaPrimera p={abierta.p} usadas={datos.primeras.map((x) => x.texto)} onGuardar={(p) => { datos.guardarPrimera(p); cerrar() }} onBorrar={(id) => { datos.borrarPrimera(id); cerrar() }} />
        </Hoja>
      )}
      {abierta?.tipo === 'semanas' && (
        <Hoja titulo="¿Cuánto se adelantó?" onCerrar={cerrar}>
          <p className="nota">Con 4 semanas o más, los hitos se cuentan desde la fecha prevista hasta los 2 años. Las vacunas van siempre desde que nació.</p>
          <label className="campo">
            <span className="etiqueta">Semanas de adelanto</span>
            <select value={datos.semanas ?? 0} onChange={(e) => datos.ponerSemanas(Number(e.target.value))}>
              <option value={0}>Nació a término</option>
              {Array.from({ length: 18 }, (_, i) => i + 1).map((s) => <option key={s} value={s}>{s === 1 ? '1 semana' : `${s} semanas`}</option>)}
            </select>
          </label>
          <button className="boton senal grande" onClick={cerrar}>Listo</button>
        </Hoja>
      )}
    </>
  )
}
