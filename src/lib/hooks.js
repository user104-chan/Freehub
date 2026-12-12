import { useEffect, useState } from 'react'

const CHIAVE_TEMA = 'freehub-tema'

// Tema dell'interfaccia: «scuro» di default, «chiaro» attivabile
// dall'interruttore nell'header. La scelta resta salvata nel browser.
export function useTema() {
  const [tema, setTema] = useState(() => {
    try {
      return localStorage.getItem(CHIAVE_TEMA) === 'chiaro' ? 'chiaro' : 'scuro'
    } catch {
      return 'scuro'
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', tema === 'scuro')
    try {
      localStorage.setItem(CHIAVE_TEMA, tema)
    } catch {
      // Archiviazione non disponibile (es. modalità privata): non è un problema
    }
  }, [tema])

  return {
    tema,
    cambiaTema: () => setTema((attuale) => (attuale === 'scuro' ? 'chiaro' : 'scuro')),
  }
}

// Imposta il titolo della scheda del browser per ogni pagina
export function usaTitoloPagina(titolo) {
  useEffect(() => {
    document.title = titolo
  }, [titolo])
}
