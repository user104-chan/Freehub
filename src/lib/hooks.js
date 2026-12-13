import { useEffect, useState } from 'react'

const CHIAVE_TEMA = 'freehub-tema'
const EVENTO_TEMA = 'freehub-tema-cambiato'
const TEMI = ['automatico', 'chiaro', 'scuro']

function leggiPreferenza() {
  try {
    const salvato = localStorage.getItem(CHIAVE_TEMA)
    return TEMI.includes(salvato) ? salvato : 'automatico'
  } catch {
    return 'automatico'
  }
}

function temaDispositivo() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'scuro' : 'chiaro'
}

function applicaTema(preferenza) {
  const effettivo = preferenza === 'automatico' ? temaDispositivo() : preferenza
  document.documentElement.classList.toggle('dark', effettivo === 'scuro')
  document.documentElement.dataset.theme = effettivo
  return effettivo
}

// Mantiene sincronizzata tra le pagine la preferenza salvata nel browser.
export function useTema() {
  const [tema, setTema] = useState(leggiPreferenza)
  const [temaAttuale, setTemaAttuale] = useState(() => applicaTema(leggiPreferenza()))

  useEffect(() => {
    const sincronizza = (evento) => {
      const preferenza = evento.detail
      if (!TEMI.includes(preferenza)) return
      setTema(preferenza)
      setTemaAttuale(applicaTema(preferenza))
    }
    window.addEventListener(EVENTO_TEMA, sincronizza)
    return () => window.removeEventListener(EVENTO_TEMA, sincronizza)
  }, [])

  useEffect(() => {
    setTemaAttuale(applicaTema(tema))
    try {
      localStorage.setItem(CHIAVE_TEMA, tema)
    } catch {
      // Il tema continua a funzionare anche se il browser blocca localStorage.
    }
  }, [tema])

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!media) return undefined
    const aggiorna = () => {
      if (leggiPreferenza() === 'automatico') setTemaAttuale(applicaTema('automatico'))
    }
    media.addEventListener?.('change', aggiorna)
    return () => media.removeEventListener?.('change', aggiorna)
  }, [])

  function impostaTema(preferenza) {
    if (!TEMI.includes(preferenza)) return
    try {
      localStorage.setItem(CHIAVE_TEMA, preferenza)
    } catch {
      // Il tema resta attivo anche se il browser non permette di salvarlo.
    }
    setTema(preferenza)
    setTemaAttuale(applicaTema(preferenza))
    window.dispatchEvent(new CustomEvent(EVENTO_TEMA, { detail: preferenza }))
  }

  return {
    tema,
    temaAttuale,
    impostaTema,
    cambiaTema: () => impostaTema(temaAttuale === 'scuro' ? 'chiaro' : 'scuro'),
  }
}

// Aggiorna titolo, anteprima social e dati strutturati per la pagina corrente.
export function usaTitoloPagina(titolo, metadati = {}) {
  const metadatiSerializzati = JSON.stringify(metadati)

  useEffect(() => {
    const descrizioneBase = 'FreeHub: pubblica, installa e leggi giochi, app e libri digitali. Gratis e open source.'
    const pagina = JSON.parse(metadatiSerializzati)
    const descrizione = pagina.descrizione || descrizioneBase
    const url = `${window.location.origin}${window.location.pathname}`
    document.title = titolo

    function meta(nome, valore, proprieta = false) {
      const attributo = proprieta ? 'property' : 'name'
      let elemento = document.head.querySelector(`meta[${attributo}="${nome}"]`)
      if (!elemento) {
        elemento = document.createElement('meta')
        elemento.setAttribute(attributo, nome)
        document.head.appendChild(elemento)
      }
      elemento.content = valore || ''
    }

    meta('description', descrizione)
    meta('og:title', titolo, true)
    meta('og:description', descrizione, true)
    meta('og:type', pagina.tipoSocial || 'website', true)
    meta('og:url', url, true)
    meta('og:image', pagina.immagine || `${window.location.origin}/favicon.svg`, true)
    meta('twitter:card', 'summary_large_image')
    meta('twitter:title', titolo)
    meta('twitter:description', descrizione)
    meta('twitter:image', pagina.immagine || `${window.location.origin}/favicon.svg`)

    let canonical = document.head.querySelector('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = url

    let datiStrutturati = document.head.querySelector('script[data-freehub-jsonld]')
    if (pagina.schema) {
      if (!datiStrutturati) {
        datiStrutturati = document.createElement('script')
        datiStrutturati.type = 'application/ld+json'
        datiStrutturati.dataset.freehubJsonld = 'true'
        document.head.appendChild(datiStrutturati)
      }
      datiStrutturati.textContent = JSON.stringify(pagina.schema)
    } else {
      datiStrutturati?.remove()
    }
  }, [titolo, metadatiSerializzati])
}
