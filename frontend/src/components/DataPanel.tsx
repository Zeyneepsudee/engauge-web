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
import type { DataPanelProps } from '../types/api'
import { formatNumber } from '../utils/project'

const ACTION_BUTTON =
  'flex items-center justify-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40'

export default function DataPanel({
  curves,
  activeCurveId,
  isCalibrated,
  onDeletePoint,
  onSortActiveCurve,
  onClearActiveCurve,
  onExport,
  onCopyClipboard,
}: DataPanelProps) {
  const activeCurve = curves.find((curve) => curve.id === activeCurveId) ?? null
  const points = activeCurve?.points ?? []
  const totalPoints = curves.reduce((sum, curve) => sum + curve.points.length, 0)

  return (
    <aside
      data-testid="data-panel"
      className="flex w-[320px] shrink-0 flex-col border-l border-slate-800 bg-slate-900"
    >
      {/* Üst başlık ve aktif eğri işlemleri */}
      <div className="flex flex-col gap-3 border-b border-slate-800 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {activeCurve && (
              <span
                className="size-2.5 shrink-0 rounded-full ring-1 ring-white/20"
                style={{ backgroundColor: activeCurve.color_hex }}
              />
            )}
            <h2 className="truncate text-sm font-medium text-slate-100">
              {activeCurve ? activeCurve.name : 'Veri Tablosu'}
            </h2>
          </div>
          <span className="num shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
            {points.length} nokta
          </span>
        </div>

        {!isCalibrated && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-400" />
            <span>Kalibre edilmedi; tabloda piksel koordinatları gösteriliyor.</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!activeCurve || points.length < 2}
            onClick={onSortActiveCurve}
            className={ACTION_BUTTON}
          >
            <ArrowUpDown size={13} />
            X&apos;e Göre Sırala
          </button>
          <button
            type="button"
            disabled={!activeCurve || points.length === 0}
            onClick={onClearActiveCurve}
            className={`${ACTION_BUTTON} hover:border-rose-500/50 hover:text-rose-200`}
          >
            <Trash2 size={13} />
            Temizle
          </button>
        </div>
      </div>

      {/* Canlı veri tablosu */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!activeCurve || points.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-500">
            <p className="font-medium text-slate-400">Henüz nokta yok</p>
            <p>
              Tuvale tıklayarak manuel nokta ekleyebilir veya sol panelden otomatik eğri
              çıkarabilirsiniz.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-900/95 text-slate-400 backdrop-blur-sm">
              <tr className="border-b border-slate-800">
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
            <tbody className="divide-y divide-slate-800/60">
              {points.map((point, index) => {
                const hasReal =
                  isCalibrated && point.real_x !== null && point.real_y !== null
                return (
                  <tr
                    key={point.id}
                    data-testid="row"
                    className="group transition-colors hover:bg-slate-800/50"
                  >
                    <td className="num px-2 py-1.5 text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        {index + 1}
                        {point.is_auto && (
                          <span title="Otomatik çıkarıldı">
                            <Sparkles size={11} className="text-cyan-400" />
                          </span>
                        )}
                      </span>
                    </td>
                    <td
                      className={`num px-2 py-1.5 text-right ${
                        hasReal ? 'text-slate-100' : 'text-slate-400'
                      }`}
                    >
                      {hasReal ? formatNumber(point.real_x!) : point.px.toFixed(1)}
                    </td>
                    <td
                      className={`num px-2 py-1.5 text-right ${
                        hasReal ? 'text-cyan-300' : 'text-slate-400'
                      }`}
                    >
                      {hasReal ? formatNumber(point.real_y!) : point.py.toFixed(1)}
                    </td>
                    <td className="px-1 py-1.5 text-right">
                      <button
                        type="button"
                        aria-label={`${index + 1}. noktayı sil`}
                        onClick={() => onDeletePoint(activeCurve.id, point.id)}
                        className="rounded p-1 text-slate-500 opacity-60 transition-opacity hover:bg-slate-800 hover:text-rose-400 group-hover:opacity-100"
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

      {/* Alt dışa aktarma paneli */}
      <div className="flex flex-col gap-2.5 border-t border-slate-800 bg-slate-900/90 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">Dışa Aktar</span>
          <span className="num text-slate-500">
            Toplam {totalPoints} nokta ({curves.length} eğri)
          </span>
        </div>

        <button
          type="button"
          disabled={!isCalibrated || !activeCurve || points.length === 0}
          onClick={onCopyClipboard}
          className="flex items-center justify-center gap-1.5 rounded-md bg-cyan-400/15 px-3 py-2 text-xs font-medium text-cyan-300 ring-1 ring-cyan-400/30 transition-colors hover:bg-cyan-400/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Copy size={14} />
          Panoya Kopyala (TSV)
        </button>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!isCalibrated || totalPoints === 0}
            onClick={() => onExport('csv')}
            className={ACTION_BUTTON}
          >
            <FileText size={13} className="text-emerald-400" />
            CSV
          </button>
          <button
            type="button"
            disabled={!isCalibrated || totalPoints === 0}
            onClick={() => onExport('excel')}
            className={ACTION_BUTTON}
          >
            <FileSpreadsheet size={13} className="text-emerald-400" />
            Excel
          </button>
          <button
            type="button"
            disabled={!isCalibrated || totalPoints === 0}
            onClick={() => onExport('json')}
            className={ACTION_BUTTON}
          >
            <FileJson size={13} className="text-cyan-400" />
            JSON
          </button>
        </div>
      </div>
    </aside>
  )
}
