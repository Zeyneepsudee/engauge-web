import { useEffect, useState } from 'react'
import { calibrateAndRecalculate, getErrorMessage } from '../api/client'
import type { CalibrationConfig } from '../types/api'

const REQUEST_DELAY_MS = 150

interface CalibrationStatus { matrix: number[][] | null; rmsError: number | null; error: string | null }

const NOT_CALIBRATED: CalibrationStatus = { matrix: null, rmsError: null, error: null }

// Eksenler değişince backend'den yeni dönüşüm matrisini alır
export function useCalibration(calibration: CalibrationConfig): CalibrationStatus {
  const [status, setStatus] = useState(NOT_CALIBRATED)
  const hasEnoughPoints = calibration.axis_points.length >= 3

  useEffect(() => {
    if (!hasEnoughPoints) return
    let isStale = false

    // Sürükleme sırasında her piksel için istek atmamak için kısa süre bekliyoruz
    const timer = setTimeout(async () => {
      let next: CalibrationStatus
      try {
        const result = await calibrateAndRecalculate(calibration, [])
        next = { matrix: result.matrix_px_to_work, rmsError: result.rms_pixel_error, error: result.error_message }
      } catch (error) {
        next = { ...NOT_CALIBRATED, error: getErrorMessage(error) }
      }
      if (!isStale) setStatus(next)
    }, REQUEST_DELAY_MS)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [calibration, hasEnoughPoints])

  return hasEnoughPoints ? status : NOT_CALIBRATED
}
