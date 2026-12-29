import { useEffect, useState } from 'react'
import { findFormulas, getErrorMessage } from '../api/client'
import type { CalibrationConfig, CurveFormula, CurveSeries } from '../types/api'

const REQUEST_DELAY_MS = 150

interface FormulaListProps { curves: CurveSeries[]; calibration: CalibrationConfig }

// Görünür eğrilerin yaklaşık formüllerini gösterir
export default function FormulaList({ curves, calibration }: FormulaListProps) {
  const [formulas, setFormulas] = useState<CurveFormula[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isStale = false
    const visibleCurves = curves.filter((curve) => curve.visible && curve.points.length > 0)

    // Nokta sürüklenirken her piksel için istek atmamak için kısa süre bekliyoruz
    const timer = setTimeout(async () => {
      try {
        const result = visibleCurves.length > 0 ? await findFormulas(visibleCurves, calibration) : []
        if (isStale) return
        setFormulas(result)
        setError(null)
      } catch (reason) {
        if (!isStale) setError(getErrorMessage(reason))
      }
    }, REQUEST_DELAY_MS)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [curves, calibration])

  if (error) return <p className="border-b border-slate-800 px-4 py-3 text-xs text-rose-200">{error}</p>
  if (formulas.length === 0) return null

  return (
    <section aria-label="Yaklaşık formüller" className="max-h-28 shrink-0 overflow-y-auto border-b border-slate-800 bg-slate-900 px-4 py-3 text-sm">
      <h3 className="mb-1 text-xs text-slate-400">Yaklaşık formül</h3>
      <ul className="flex flex-col gap-1">
        {formulas.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-3">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color_hex }} />
            <span className="text-slate-300">{item.name}</span>
            {item.formula ? (
              <span className="num text-cyan-300">{item.formula}</span>
            ) : (
              <span className="text-slate-400">Basit bir formül bulunamadı.</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
