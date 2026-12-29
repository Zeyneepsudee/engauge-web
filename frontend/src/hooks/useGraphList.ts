import { useState } from 'react'
import type { CurveSeries, FoundGraph, ProjectState } from '../types/api'

// Eksenleri girilmiş ve noktası olan grafik hazırdır
function isFinished(project?: ProjectState): boolean {
  if (!project) return false
  return project.curves.some((curve) => curve.points.some((point) => point.real_x !== null))
}

// PDF'te bulunan grafiklerin listesi ve her birinde yapılan çalışma
export function useGraphList(openProject: ProjectState) {
  const [graphs, setGraphs] = useState<FoundGraph[]>([])
  const [savedProjects, setSavedProjects] = useState<Record<string, ProjectState>>({}) // görsel kimliğine göre

  // Şu an açık olan grafiğin son halini de saklananlara ekle
  const openIndex = graphs.findIndex((graph) => graph.image_id === openProject.image_id)
  const projects = { ...savedProjects }
  if (openIndex !== -1) projects[graphs[openIndex].image_id] = openProject

  const finishedIds = graphs.map((graph) => graph.image_id).filter((id) => isFinished(projects[id]))
  const nextGraph = graphs.slice(openIndex + 1).find((graph) => !finishedIds.includes(graph.image_id))

  // Yeni PDF açılınca eski liste ve çalışmalar silinir
  function replaceGraphs(newGraphs: FoundGraph[]) {
    setGraphs(newGraphs)
    setSavedProjects({})
  }

  // Hazır grafiklerin çizgileri, adları "Grafik 3 Çizgi 1" biçiminde
  function getFinishedCurves(): CurveSeries[] {
    return graphs.flatMap((graph, index) => {
      if (!finishedIds.includes(graph.image_id)) return []
      const curves = projects[graph.image_id].curves.filter((curve) => curve.points.length > 0)
      return curves.map((curve) => ({ ...curve, name: `Grafik ${index + 1} ${curve.name}` }))
    })
  }

  return {
    graphs,
    projects,
    finishedIds,
    nextGraph,
    replaceGraphs,
    getFinishedCurves,
    saveOpenProject: () => setSavedProjects(projects),
  }
}
