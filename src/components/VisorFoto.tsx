/** Foto a pantalla completa (toca fuera o ✕ para cerrar) */
export function VisorFoto({ url, onCerrar }: { url: string; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={onCerrar}>
      <img src={url} alt="Cuadrante" className="max-h-full max-w-full rounded-xl object-contain" />
      <button className="absolute right-4 top-4 text-3xl text-white" onClick={onCerrar} aria-label="Cerrar">
        ✕
      </button>
    </div>
  )
}
