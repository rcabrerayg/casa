import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { dia, type Person } from './bebe'
import { ETAPAS, type Hito } from './hitos'

export type Cita = { id: string; person_id: string | null; clave: string | null; titulo: string; fecha: string; hora: string | null; nota: string | null; hecha: boolean }
export type Marca = { clave: string; visto_el: string | null; comentar: boolean }
export type PrimeraVez = { id: string; fecha: string; texto: string }

export const HITOS = new Map(ETAPAS.flatMap((e) => e.hitos.map((x): [string, Hito & { m: number }] => [x.k, { ...x, m: e.m }])))

const edadTexto = (m: number) => (m === 1 ? 'al mes' : m < 24 ? `a los ${m} meses` : m === 30 ? 'a los 2 años y medio' : `a los ${m / 12} años`)
/** De dónde sale el hito y cómo leerlo, sin convertirlo en un examen. */
export function contexto(k: string) {
  const x = HITOS.get(k)
  if (!x) return ''
  if (Array.isArray(x.f)) return `Puede llegar entre los ${Math.round(x.f[0])} y los ${Math.round(x.f[1])} meses, y todo eso es normal (OMS).${k === 'm12-gatea' ? ' Hay niños que no gatean.' : ''}`
  if (x.f === 'mes1') return 'Suele verse durante el primer mes (Asociación Gallega de Pediatría de Atención Primaria).'
  if (x.f === 'aep') return 'La comida empieza en torno a los 6 meses y nunca antes de los 4 (Asociación Española de Pediatría).'
  const t = edadTexto(x.m)
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}, 3 de cada 4 niños o más ya lo hacen (CDC). Cada uno lleva su ritmo.`
}

// Vacunas: calendario de Canarias (BOC 14-07-2026). Revisiones: guía del SCS de 2019, orientativas.
type Sugerida = { k: string; m: number; titulo: string; detalle: string }
const SUGERIDAS: Sugerida[] = [
  { k: 'c2', m: 2, titulo: 'Vacunas y revisión de los 2 meses', detalle: 'Hexavalente, neumococo, meningococo B y rotavirus.' },
  { k: 'c4', m: 4, titulo: 'Vacunas y revisión de los 4 meses', detalle: 'Hexavalente, neumococo, meningococo B, meningococo ACWY y rotavirus.' },
  { k: 'c6', m: 6, titulo: 'Vacunas de los 6 meses', detalle: 'Neumococo, y rotavirus si la marca es de 3 dosis.' },
  { k: 'c9', m: 9, titulo: 'Revisión de los 9 meses', detalle: 'Sin vacunas.' },
  { k: 'c11', m: 11, titulo: 'Vacunas de los 11 meses', detalle: 'Hexavalente y neumococo.' },
  { k: 'c12', m: 12, titulo: 'Vacunas y revisión de los 12 meses', detalle: 'Triple vírica, meningococo B y meningococo ACWY.' },
  { k: 'c15', m: 15, titulo: 'Vacuna de los 15 meses', detalle: 'Varicela.' },
  { k: 'c18', m: 18, titulo: 'Revisión de los 18 meses', detalle: 'Con un cuestionario sobre su desarrollo.' },
  { k: 'c24', m: 24, titulo: 'Revisión de los 2 años', detalle: 'Sin vacunas nuevas en Canarias.' },
  { k: 'c36', m: 36, titulo: 'Vacuna de los 3 años', detalle: 'Tetravírica.' },
]

// ——— Fechas (AAAA-MM-DD, siempre en hora de Canarias) ———
export const hoy = () => dia(Date.now())
export const sumarDias = (f: string, n: number) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10)
export function sumarMeses(f: string, n: number) {
  const [a, m, d] = f.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo))).toISOString().slice(0, 10)
}
export function fechaTexto(f: string, conDia = false) {
  const otroAno = f.slice(0, 4) !== hoy().slice(0, 4)
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(conDia ? { weekday: 'long' } : {}), ...(otroAno ? { year: 'numeric' } : {}) })
    .format(new Date(`${f}T12:00:00Z`))
    .replace(',', '')
}
export const horaTexto = (x: string | null) => (x ? x.slice(0, 5) : '')

/** Desde cuándo se cuentan los hitos: edad corregida si se adelantó más de 3 semanas, y solo hasta los 2 años. */
export function baseHitos(nacio: string, semanas: number | null) {
  return semanas && semanas > 3 && hoy() < sumarMeses(nacio, 24) ? sumarDias(nacio, semanas * 7) : nacio
}
export function etapaActual(base: string) {
  const i = ETAPAS.findIndex((e) => hoy() < sumarMeses(base, e.m))
  return i < 0 ? ETAPAS.length - 1 : i
}

/** Una cita para pintar: la apuntada, o la sugerida del calendario si aún no tiene fecha. */
export type Prevista = { id: string; clave: string | null; titulo: string; detalle: string; desde: string; cita: Cita | null; pasada: boolean }
export function previstas(nacio: string | null, citas: Cita[]): Prevista[] {
  const x = hoy()
  const pasada = (c: Cita) => c.hecha || c.fecha < x
  const sug = nacio ? SUGERIDAS.map((s) => ({ ...s, desde: sumarMeses(nacio, s.m) })) : []
  if (nacio) {
    // Primera gripe: el primer octubre con 6 meses cumplidos.
    const seis = sumarMeses(nacio, 6)
    const ano = Number(seis.slice(0, 4))
    sug.push({ k: 'gripe1', m: 0, titulo: 'Primera vacuna de la gripe', detalle: 'En la campaña de otoño.', desde: `${seis <= `${ano}-10-01` ? ano : ano + 1}-10-01` })
  }
  const deCatalogo = sug.map((s): Prevista => {
    const c = citas.find((y) => y.clave === s.k) ?? null
    return { id: s.k, clave: s.k, titulo: s.titulo, detalle: s.detalle, desde: c?.fecha ?? s.desde, cita: c, pasada: !!c && pasada(c) }
  })
  const propias = citas
    .filter((c) => !sug.some((s) => s.k === c.clave))
    .map((c): Prevista => ({ id: c.id, clave: c.clave, titulo: c.titulo, detalle: '', desde: c.fecha, cita: c, pasada: pasada(c) }))
  return [...deCatalogo, ...propias].sort((a, b) => a.desde.localeCompare(b.desde) || (a.cita?.hora ?? '').localeCompare(b.cita?.hora ?? ''))
}

/** Lo que merece salir en «Ahora»: una cita de hoy a pasado mañana, o una sin fecha que ya toca pedir. */
export function paraAhora(ps: Prevista[]): Prevista | undefined {
  const x = hoy()
  const pend = ps.filter((p) => !p.pasada)
  return pend.find((p) => p.cita && p.desde <= sumarDias(x, 2)) ?? pend.find((p) => !p.cita && p.desde <= sumarDias(x, 14) && p.desde >= sumarDias(x, -60))
}

export function cuandoCita(p: Prevista) {
  const x = hoy()
  if (!p.cita) return p.desde > x ? `A partir del ${fechaTexto(p.desde)}` : 'Ya se puede pedir'
  const d = p.desde === x ? 'Hoy' : p.desde === sumarDias(x, 1) ? 'Mañana' : fechaTexto(p.desde, true)
  const t = p.cita.hora ? `${d} a las ${horaTexto(p.cita.hora)}` : d
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// ——— Datos ———
export type DatosCrece = { citas: Cita[]; marcas: Marca[]; primeras: PrimeraVez[]; semanas: number | null }
const VACIO: DatosCrece = { citas: [], marcas: [], primeras: [], semanas: null }

async function cargar(personId: string): Promise<DatosCrece> {
  const [c, m, p, s] = await Promise.all([
    supabase.from('citas').select('id, person_id, clave, titulo, fecha, hora, nota, hecha').or(`person_id.eq.${personId},person_id.is.null`).order('fecha'),
    supabase.from('bebe_hitos').select('clave, visto_el, comentar').eq('person_id', personId),
    supabase.from('primeras_veces').select('id, fecha, texto').eq('person_id', personId).order('fecha', { ascending: false }),
    supabase.from('people').select('semanas_antes').eq('id', personId).single(),
  ])
  const error = c.error ?? m.error ?? p.error ?? s.error
  if (error) throw error
  return { citas: c.data as Cita[], marcas: m.data as Marca[], primeras: p.data as PrimeraVez[], semanas: (s.data?.semanas_antes as number | null) ?? null }
}

/**
 * Datos de «Crece», al día en los dos móviles. Los cambios se pintan al momento y se guardan en orden;
 * si uno falla se vuelve a lo del servidor y se dice.
 */
export function useCrece(bebe: Person) {
  const clave = `casa.crece.${bebe.id}`
  const [datos, setDatos] = useState<DatosCrece>(() => {
    try {
      return (JSON.parse(localStorage.getItem(clave) ?? 'null') as DatosCrece | null) ?? VACIO
    } catch {
      return VACIO
    }
  })
  const [listo, setListo] = useState(false)
  const [error, setError] = useState('')
  const enVuelo = useRef(0)
  const cola = useRef<Promise<unknown>>(Promise.resolve())
  const turno = useRef(0)

  const recargar = useCallback(async () => {
    const t = ++turno.current
    try {
      const d = await cargar(bebe.id)
      if (t !== turno.current || enVuelo.current) return true
      setDatos(d)
      try {
        localStorage.setItem(clave, JSON.stringify(d))
      } catch {
        /* sin almacenamiento: solo se pierde la copia de respaldo */
      }
      return true
    } catch {
      return false
    } finally {
      setListo(true)
    }
  }, [bebe.id, clave])

  useEffect(() => {
    const traer = async () => {
      const bien = await recargar()
      setError(bien ? '' : 'Sin conexión: esto es lo último que se cargó.')
    }
    void traer()
    const canal = supabase.channel(`crece-${bebe.id}-${crypto.randomUUID()}`)
    for (const table of ['citas', 'bebe_hitos', 'primeras_veces']) canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => void recargar())
    canal.subscribe()
    const vuelve = () => document.visibilityState === 'visible' && void traer()
    document.addEventListener('visibilitychange', vuelve)
    window.addEventListener('online', vuelve)
    return () => {
      void supabase.removeChannel(canal)
      document.removeEventListener('visibilitychange', vuelve)
      window.removeEventListener('online', vuelve)
    }
  }, [bebe.id, recargar])

  const cambiar = useCallback(
    (pinta: (d: DatosCrece) => DatosCrece, guarda: () => PromiseLike<{ error: unknown }>) => {
      setError('')
      setDatos(pinta)
      enVuelo.current++
      cola.current = cola.current.then(async () => {
        let mal = false
        try {
          mal = !!(await guarda()).error
        } catch {
          mal = true
        }
        enVuelo.current--
        if (mal) {
          setError('No se ha podido guardar. Prueba otra vez con conexión.')
          // Sin red no hay servidor al que volver: se recupera la última copia buena.
          if (!enVuelo.current && !(await recargar())) {
            try {
              setDatos((JSON.parse(localStorage.getItem(clave) ?? 'null') as DatosCrece | null) ?? VACIO)
            } catch {
              /* sin copia */
            }
          }
        } else if (!enVuelo.current) await recargar()
      })
    },
    [clave, recargar],
  )

  function marcar(k: string, cambio: Partial<Omit<Marca, 'clave'>>) {
    const m: Marca = { visto_el: null, comentar: false, ...datos.marcas.find((x) => x.clave === k), ...cambio, clave: k }
    const vacia = !m.visto_el && !m.comentar
    cambiar(
      (d) => ({ ...d, marcas: [...d.marcas.filter((x) => x.clave !== k), ...(vacia ? [] : [m])] }),
      () =>
        vacia
          ? supabase.from('bebe_hitos').delete().eq('person_id', bebe.id).eq('clave', k)
          : supabase.from('bebe_hitos').upsert({ ...m, person_id: bebe.id, updated_at: new Date().toISOString() }, { onConflict: 'person_id,clave' }),
    )
  }

  function guardarCita(c: Cita) {
    const { id, ...resto } = c
    cambiar(
      (d) => ({ ...d, citas: [...d.citas.filter((x) => x.id !== id), c] }),
      // Las del calendario son una por bebé: si el otro móvil ya le puso fecha, se actualiza esa.
      () => (c.clave ? supabase.from('citas').upsert(resto, { onConflict: 'person_id,clave' }) : supabase.from('citas').upsert(c)),
    )
  }
  function borrarCita(c: Cita) {
    cambiar(
      (d) => ({ ...d, citas: d.citas.filter((x) => x.id !== c.id) }),
      () => {
        const q = supabase.from('citas').delete()
        return c.clave && c.person_id ? q.eq('person_id', c.person_id).eq('clave', c.clave) : q.eq('id', c.id)
      },
    )
  }

  function guardarPrimera(p: PrimeraVez) {
    cambiar(
      (d) => ({ ...d, primeras: [p, ...d.primeras.filter((x) => x.id !== p.id)].sort((a, b) => b.fecha.localeCompare(a.fecha)) }),
      () => supabase.from('primeras_veces').upsert({ ...p, person_id: bebe.id }),
    )
  }
  function borrarPrimera(id: string) {
    cambiar(
      (d) => ({ ...d, primeras: d.primeras.filter((x) => x.id !== id) }),
      () => supabase.from('primeras_veces').delete().eq('id', id),
    )
  }

  function ponerSemanas(n: number) {
    cambiar(
      (d) => ({ ...d, semanas: n }),
      () => supabase.from('people').update({ semanas_antes: n }).eq('id', bebe.id),
    )
  }

  return { ...datos, listo, error, marcar, guardarCita, borrarCita, guardarPrimera, borrarPrimera, ponerSemanas }
}
export type Crece = ReturnType<typeof useCrece>
