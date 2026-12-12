import { marked } from 'marked'
import DOMPurify from 'dompurify'

/**
 * Converte il Markdown (descrizioni dei progetti) in HTML **sicuro**:
 * 1. marked genera l'HTML dal Markdown;
 * 2. DOMPurify rimuove tutto ciò che è pericoloso (script, attributi evento…).
 * Nessun contenuto utente arriva nel browser senza passare da qui.
 */
export function markdownSicuro(testo) {
  if (!testo) return ''
  const html = marked.parse(testo, { breaks: true })
  return DOMPurify.sanitize(html)
}
