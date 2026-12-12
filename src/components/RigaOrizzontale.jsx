/**
 * Riga orizzontale scorrevole di card (Di tendenza, Novità, …).
 * Su telefono si scorre col dito, su computer con la rotella/trascinamento.
 */
export default function RigaOrizzontale({ titolo, icona: Icona, descrizione, children }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          {Icona && <Icona className="size-5 text-primary" aria-hidden="true" />}
          {titolo}
        </h2>
        {descrizione && <p className="mt-0.5 text-sm text-muted-foreground">{descrizione}</p>}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-1">
        {children}
      </div>
    </section>
  )
}
