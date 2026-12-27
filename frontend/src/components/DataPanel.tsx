// GEÇİCİ: Asıl bileşeni Kişi 3 yazacak.
import type { DataPanelProps } from '../types/api'

export default function DataPanel(props: DataPanelProps) {
  const curve = props.curves.find((item) => item.id === props.activeCurveId)
  if (!curve) return null
  return (
    <aside data-testid="data-panel" className="flex w-64 shrink-0 flex-col gap-2 overflow-y-auto border-l border-slate-800 bg-slate-900 p-3 text-xs">
      <b>{curve.name} ({curve.points.length})</b>
      <button onClick={props.onSortActiveCurve}>Sırala</button>
      <button onClick={props.onClearActiveCurve}>Temizle</button>
      <button onClick={props.onCopyClipboard}>Kopyala</button>
      <button onClick={() => props.onExport('csv')}>CSV</button>
      {curve.points.map((p) => (
        <div key={p.id} data-testid="row" className="num flex justify-between">
          {props.isCalibrated ? `${p.real_x?.toFixed(3)} ${p.real_y?.toFixed(3)}` : `${p.px.toFixed(0)} ${p.py.toFixed(0)} px`}
          <button onClick={() => props.onDeletePoint(curve.id, p.id)}>x</button>
        </div>
      ))}
    </aside>
  )
}
