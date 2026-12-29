import { Check, FileSpreadsheet } from 'lucide-react'
import { getImageUrl } from '../api/client'
import type { FoundGraph } from '../types/api'
import { PRIMARY_BUTTON } from '../utils/styles'

interface GraphGalleryProps {
  graphs: FoundGraph[]
  finishedIds: string[]
  onOpen: (graph: FoundGraph) => void
  onDownloadAll: () => void
}

// PDF'te bulunan grafiklerin listesi; tıklanan grafik açılır
export default function GraphGallery({ graphs, finishedIds, onOpen, onDownloadAll }: GraphGalleryProps) {
  return (
    <section aria-label="Bulunan grafikler" className="flex-1 overflow-y-auto p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">PDF'te {graphs.length} grafik bulundu</h2>
          <p className="mt-1 text-muted">Bir grafiğe tıkla, eksenlerini tanıt ve çizgisini seç. {finishedIds.length} grafik hazır.</p>
        </div>
        <button
          type="button"
          disabled={finishedIds.length === 0}
          data-tip="Hazır olan bütün grafiklerin değerlerini tek Excel dosyasında indirir."
          onClick={onDownloadAll}
          className={PRIMARY_BUTTON}
        >
          <FileSpreadsheet size={18} />
          Hazır olanları indir
        </button>
      </div>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
        {graphs.map((graph, index) => (
          <li key={graph.image_id}>
            <button
              type="button"
              onClick={() => onOpen(graph)}
              className="w-full overflow-hidden rounded-md border border-line bg-panel text-left hover:border-accent"
            >
              <img src={getImageUrl(graph.image_id)} alt="" loading="lazy" className="h-40 w-full bg-white object-contain p-2" />
              <span className="flex items-center gap-2 border-t border-line px-3 py-2">
                <span className="font-medium">Grafik {index + 1}</span>
                <span className="text-sm text-muted">Sayfa {graph.page_number}</span>
                {finishedIds.includes(graph.image_id) && (
                  <span className="ml-auto flex items-center gap-1 text-sm font-medium text-accent">
                    <Check size={16} />
                    Hazır
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
