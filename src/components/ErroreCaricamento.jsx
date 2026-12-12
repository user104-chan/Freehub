import { RotateCcw } from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'

// Messaggio di errore leggibile, con pulsante per riprovare
export default function ErroreCaricamento({ onRiprova }) {
  return (
    <div className="rounded-xl border border-dashed p-8 text-center" role="alert">
      <p className="font-medium">Ops, il caricamento non è andato a buon fine.</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Controlla la connessione e riprova tra poco.
      </p>
      {onRiprova && (
        <Bottone variante="contorno" dimensione="sm" className="mt-4" onClick={onRiprova}>
          <RotateCcw /> Riprova
        </Bottone>
      )}
    </div>
  )
}
