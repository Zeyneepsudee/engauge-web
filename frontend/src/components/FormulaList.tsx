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

  if (error) return <p className="border-b border-line px-4 py-3 text-xs text-danger">{error}</p>
  if (formulas.length === 0) return null

  return (
    <section aria-label="Yaklaşık formüller" className="max-h-36 shrink-0 overflow-y-auto border-b border-line bg-panel px-5 py-2">
      <ul className="flex flex-wrap gap-x-8 gap-y-1">
        {formulas.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-3">
            <p className="flex items-center gap-2 text-sm whitespace-nowrap text-muted">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color_hex }} />
              {item.name}
            </p>
            {item.formula ? (
              <p className="num text-xl font-semibold">
                {/* key: formül değişince fosforlu kalem yeniden çizer */}
                <span key={item.formula} className="marker px-1">{item.formula}</span>
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-muted">Basit bir formül bulunamadı.</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
