import { useEffect, useState } from 'react'
import { cargar, conPendientes, cuando, dia, edad, escuchar, kilos, minutos, type BabyEvent, type Person } from '../lib/bebe'
import { cuandoCita, HITOS, previstas, type Crece } from '../lib/crece'

type Fila = {
  dia: string
  tomas: number
  pecho: number
  pechoMin: number
  mlMama: number
  mlFormula: number
  pipis: number
  cacas: number
  extracciones: number
  mlSacados: number
  peso: number | null
}

function porDia(eventos: BabyEvent[]): Fila[] {
  const filas = new Map<string, Fila>()
  for (const e of [...eventos].reverse()) {
    const d = dia(e.at)
    const f =
      filas.get(d) ??
      { dia: d, tomas: 0, pecho: 0, pechoMin: 0, mlMama: 0, mlFormula: 0, pipis: 0, cacas: 0, extracciones: 0, mlSacados: 0, peso: null }
    if (e.kind === 'toma') {
      f.tomas++
      if (e.side === 'izq' || e.side === 'dcho') {
        f.pecho++
        if (e.ended_at) f.pechoMin += minutos(e.at, e.ended_at)
      }
      if (e.side === 'extraida') f.mlMama += e.ml ?? 0
      if (e.side === 'bib') f.mlFormula += e.ml ?? 0
    }
    if (e.kind === 'panal') {
      if (e.panal !== 'caca') f.pipis++
      if (e.panal !== 'pipi') f.cacas++
    }
    if (e.kind === 'extraccion') {
      f.extracciones++
      f.mlSacados += e.ml ?? 0
    }
    if (e.kind === 'peso' && e.gramos) f.peso = e.gramos
    filas.set(d, f)
  }
  // Todos los días seguidos, del primero apuntado a hoy: un hueco sin apuntes no es lo mismo que «0 tomas».
  const vacia = (d: string): Fila => ({ dia: d, tomas: 0, pecho: 0, pechoMin: 0, mlMama: 0, mlFormula: 0, pipis: 0, cacas: 0, extracciones: 0, mlSacados: 0, peso: null })
  const dias = [...filas.keys()].sort()
  if (!dias.length) return []
  const todos: Fila[] = []
  const hoy = dia(Date.now())
  for (let t = Date.parse(`${dias[0]}T12:00:00Z`); ; t += 86400_000) {
    const d = new Date(t).toISOString().slice(0, 10)
    if (d > hoy) break
    todos.push(filas.get(d) ?? vacia(d))
  }
  return todos.reverse()
}

const sinApuntes = (f: Fila) => !f.tomas && !f.pipis && !f.cacas && !f.extracciones && !f.peso

const fecha = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

function texto(bebe: Person, dudas: string[], filas: Fila[], ultimaCaca: BabyEvent | undefined, ahora: number) {
  const l = [`${bebe.name}${bebe.birth_at ? ` · ${edad(bebe.birth_at, ahora)}` : ''}`]
  if (dudas.length) l.push(`Para comentar: ${dudas.join('; ')}`)
  if (ultimaCaca) l.push(`Última caca: ${cuando(ultimaCaca.at, ahora)}`)
  for (const f of filas) {
    if (sinApuntes(f)) {
      l.push(`${fecha(f.dia)}: sin apuntes`)
      continue
    }
    const partes = [
      `${f.tomas} tomas`,
      f.mlMama ? `${f.mlMama} ml leche de mamá` : '',
      f.mlFormula ? `${f.mlFormula} ml fórmula` : '',
      f.pecho ? `${f.pecho} al pecho${f.pechoMin ? ` (${f.pechoMin} min)` : ''}` : '',
      `${f.pipis} pañales con pipí`,
      `${f.cacas} con caca`,
      f.extracciones ? `sacaleches ${f.extracciones} veces (${f.mlSacados} ml)` : '',
      f.peso ? `peso ${kilos(f.peso)}` : '',
    ].filter(Boolean)
    l.push(`${fecha(f.dia)}: ${partes.join(', ')}`)
  }
  return l.join('\n')
}

export default function Resumen({ bebe, crece }: { bebe: Person; crece: Crece }) {
  const [eventos, setEventos] = useState<BabyEvent[]>([])
  const [copiado, setCopiado] = useState('')
  const ahora = Date.now()

  useEffect(() => {
    const horas = bebe.birth_at ? Math.ceil((Date.now() - new Date(bebe.birth_at).getTime()) / 3600_000) + 24 : 24 * 30
    const cargarTodo = async () => setEventos(conPendientes(await cargar(bebe.id, horas)))
    void cargarTodo()
    return escuchar(bebe.id, () => void cargarTodo(), 'resumen')
  }, [bebe.id, bebe.birth_at])

  const filas = porDia(eventos)
  const dudas = crece.marcas.filter((m) => m.comentar).flatMap((m) => {
    const x = HITOS.get(m.clave)
    return x ? [`${x.t}${m.visto_el ? '' : ' (aún no lo hemos visto)'}`] : []
  })
  const cita = previstas(bebe.birth_at ? dia(bebe.birth_at) : null, crece.citas).find((p) => p.cita && !p.pasada)
  const ultimaCaca = eventos.find((e) => e.kind === 'panal' && e.panal !== 'pipi')
  const pesos = eventos.filter((e) => e.kind === 'peso')

  async function compartir() {
    const t = texto(bebe, dudas, filas, ultimaCaca, ahora)
    try {
      if (navigator.share) await navigator.share({ title: `Resumen de ${bebe.name}`, text: t })
      else {
        await navigator.clipboard.writeText(t)
        setCopiado('Copiado. Pégalo donde quieras.')
      }
    } catch {
      /* compartir cancelado */
    }
  }

  return (
    <>
      {cita && <p className="aviso"><b>{cita.titulo}</b><br />{cuandoCita(cita)}</p>}
      {dudas.length > 0 && (
        <section className="bloque" aria-labelledby="dudas">
          <h2 id="dudas" className="ceja">Para comentar</h2>
          <ul className="dudas">{dudas.map((d) => <li key={d}>{d}</li>)}</ul>
        </section>
      )}
      <section className="datos-clave">
        <div>
          <span className="ceja">Última caca</span>
          <b>{ultimaCaca ? cuando(ultimaCaca.at, ahora) : '—'}</b>
        </div>
        <div>
          <span className="ceja">Último peso</span>
          <b>{pesos[0]?.gramos ? kilos(pesos[0].gramos) : '—'}</b>
        </div>
      </section>

      {filas.length === 0 && <p className="nota">Aún no hay nada apuntado.</p>}
      <ul className="dias-pediatra">
        {filas.map((f, i) => (
          <li key={f.dia}>
            <h3>
              {fecha(f.dia)}
              {i === 0 && <span className="nota"> · hoy, en curso</span>}
            </h3>
            {sinApuntes(f) ? (
              <p className="nota">Sin apuntes</p>
            ) : (
              <dl>
                <dt>Tomas</dt>
                <dd>
                  {f.tomas}
                  {[
                    f.pecho ? `pecho ${f.pecho}${f.pechoMin ? ` · ${f.pechoMin} min` : ''}` : '',
                    f.mlMama ? `mamá ${f.mlMama} ml` : '',
                    f.mlFormula ? `fórmula ${f.mlFormula} ml` : '',
                  ]
                    .filter(Boolean)
                    .map((t) => <span key={t} className="nota"> · {t}</span>)}
                </dd>
                <dt>Pañales</dt>
                <dd>{f.pipis} pipí · {f.cacas} caca</dd>
                {f.extracciones > 0 && (
                  <>
                    <dt>Sacaleches</dt>
                    <dd>{f.extracciones} {f.extracciones === 1 ? 'vez' : 'veces'} · {f.mlSacados} ml</dd>
                  </>
                )}
                {f.peso && (
                  <>
                    <dt>Peso</dt>
                    <dd>{kilos(f.peso)}</dd>
                  </>
                )}
              </dl>
            )}
          </li>
        ))}
      </ul>
      <p className="nota">Días naturales en hora de Canarias.</p>

      <button className="boton" onClick={compartir}>Compartir resumen</button>
      {copiado && <p role="status" className="nota">{copiado}</p>}
    </>
  )
}
