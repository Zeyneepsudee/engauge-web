import { useEffect, useRef } from 'react'
import {
  AlertCircle,
  ArrowUpDown,
  Copy,
  FileJson,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { DataPanelProps, ExportFormat } from '../types/api'
import { formatNumber } from '../utils/project'

const ACTION_BUTTON =
  'flex items-center justify-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-sm text-ink transition-colors hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40'

const DOWNLOADS: { format: ExportFormat; label: string; tip: string; icon: LucideIcon }[] = [
  { format: 'excel', label: 'Excel', tip: 'Excel dosyası (.xlsx) indirir.', icon: FileSpreadsheet },
  { format: 'csv', label: 'CSV', tip: 'Çoğu programın açabildiği düz tablo dosyası indirir.', icon: FileText },
  { format: 'json', label: 'JSON', tip: 'Yazılımcıların kullandığı veri dosyası indirir.', icon: FileJson },
]

export default function DataPanel({
  curves,
  activeCurveId,
  isCalibrated,
  selectedPointId,
  onPointSelected,
  onDeletePoint,
  onSortActiveCurve,
  onClearActiveCurve,
  onExport,
  onCopyClipboard,
}: DataPanelProps) {
  const activeCurve = curves.find((curve) => curve.id === activeCurveId) ?? null
  const points = activeCurve?.points ?? []
  const totalPoints = curves.reduce((sum, curve) => sum + curve.points.length, 0)
  const selectedRowRef = useRef<HTMLTableRowElement>(null)

  // Grafikte seçilen noktanın satırı tabloda görünür hale gelsin
  useEffect(() => {
    selectedRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedPointId])

  return (
    <aside
      data-testid="data-panel"
      className="flex w-[270px] shrink-0 flex-col border-l border-line bg-panel"
    >
      {/* Üst başlık ve aktif eğri işlemleri */}
      <div className="flex flex-col gap-3 border-b border-line p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {activeCurve && (
              <span
                className="size-2.5 shrink-0 rounded-full ring-1 ring-line"
                style={{ backgroundColor: activeCurve.color_hex }}
              />
            )}
            <h2 className="truncate text-base font-medium text-ink">
              {activeCurve ? activeCurve.name : 'Veri Tablosu'}
            </h2>
          </div>
          <span className="num shrink-0 rounded-full bg-soft px-2 py-0.5 text-sm text-ink">
            {points.length} nokta
          </span>
        </div>

        {!isCalibrated && (
          <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-2.5 py-2 text-sm text-warning">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-warning" />
            <span>Eksenler tanıtılmadı, değerler piksel olarak gösteriliyor.</span>
          </div>
        )}
      </div>

      {/* Canlı veri tablosu */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!activeCurve || points.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
            <p className="font-medium text-muted">Henüz nokta yok</p>
            <p>
              Grafikte bir çizgi seçince değerleri burada görünür.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-panel/95 text-muted backdrop-blur-sm">
              <tr className="border-b border-line">
                <th className="w-10 px-2 py-2 text-left font-medium">#</th>
                <th className="px-2 py-2 text-right font-medium">
                  {isCalibrated ? 'X' : 'X (px)'}
                </th>
                <th className="px-2 py-2 text-right font-medium">
                  {isCalibrated ? 'Y' : 'Y (px)'}
                </th>
                <th className="w-8 px-1 py-2" aria-label="Sil" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {points.map((point, index) => {
                const hasReal =
                  isCalibrated && point.real_x !== null && point.real_y !== null
                return (
                  <tr
                    key={point.id}
                    data-testid="row"
                    ref={point.id === selectedPointId ? selectedRowRef : undefined}
                    aria-selected={point.id === selectedPointId}
                    onClick={() => onPointSelected(point.id)}
                    className={`group cursor-pointer scroll-my-10 ${
                      point.id === selectedPointId ? 'bg-marker' : 'hover:bg-soft'
                    }`}
                  >
                    <td className="num px-2 py-1.5 text-muted">
                      <span className="inline-flex items-center gap-1">
                        {index + 1}
                        {point.is_auto && (
                          <span data-tip="Bu noktayı program buldu.">
                            <Sparkles size={11} className="text-accent" />
                          </span>
                        )}
                      </span>
                    </td>
                    <td
                      className={`num px-2 py-1.5 text-right ${
                        hasReal ? 'text-ink' : 'text-muted'
                      }`}
                    >
                      {hasReal ? formatNumber(point.real_x!) : point.px.toFixed(1)}
                    </td>
                    <td
                      className={`num px-2 py-1.5 text-right ${
                        hasReal ? 'text-accent' : 'text-muted'
                      }`}
                    >
                      {hasReal ? formatNumber(point.real_y!) : point.py.toFixed(1)}
                    </td>
                    <td className="px-1 py-1.5 text-right">
                      <button
                        type="button"
                        data-tip="Bu noktayı siler."
                        aria-label={`${index + 1}. noktayı sil`}
                        onClick={(event) => {
                          event.stopPropagation() // satır da seçilmesin
                          onDeletePoint(activeCurve.id, point.id)
                        }}
                        className="rounded p-1 text-muted opacity-60 transition-opacity hover:bg-soft hover:text-danger group-hover:opacity-100"
                      >
                        <X size={13} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* İndirme düğmeleri hep görünür */}
      <div className="border-t border-line px-4 py-3">
        <h3 className="mb-2 text-sm text-muted">Bütün çizgileri indir</h3>
        <div className="grid grid-cols-3 gap-2">
          {DOWNLOADS.map(({ format, label, tip, icon: Icon }) => (
            <button
              key={format}
              type="button"
              data-tip={tip}
              disabled={!isCalibrated || totalPoints === 0}
              onClick={() => onExport(format)}
              className={ACTION_BUTTON}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Az kullanılan işlemler kapalı başlık altında */}
      <details className="border-t border-line text-sm">
        <summary
          data-tip="Tabloyu kopyalama, sıralama ve temizleme."
          className="cursor-pointer px-4 py-3 text-ink hover:bg-soft"
        >
          Diğer işlemler
        </summary>
        <div className="grid grid-cols-2 gap-2 px-4 pb-4">
          <button
            type="button"
            data-tip="Seçili çizginin değerlerini kopyalar. Excel'e veya Google E-Tablolar'a yapıştırabilirsin."
            disabled={!isCalibrated || points.length === 0}
            onClick={onCopyClipboard}
            className={ACTION_BUTTON}
          >
            <Copy size={13} />
            Kopyala
          </button>
          <button
            type="button"
            data-tip="Noktaları X değerine göre küçükten büyüğe dizer."
            disabled={points.length < 2}
            onClick={onSortActiveCurve}
            className={ACTION_BUTTON}
          >
            <ArrowUpDown size={13} />
            X&apos;e göre sırala
          </button>
          <button
            type="button"
            data-tip="Bu çizginin bütün noktalarını siler. Geri Al ile dönebilirsin."
            disabled={points.length === 0}
            onClick={onClearActiveCurve}
            className={`${ACTION_BUTTON} col-span-2 hover:border-danger/50 hover:text-danger`}
          >
            <Trash2 size={13} />
            Noktaları temizle
          </button>
        </div>
      </details>
    </aside>
  )
}
