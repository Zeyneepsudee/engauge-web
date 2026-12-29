const POINTS = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const LABELED_POINTS = [2, 5, 8] // değeri yazılan noktalar

const sine = (x: number) => 10 * Math.sin(x) + 15
const toScreen = (x: number) => ({ x: 30 + x * 50, y: 290 - sine(x) * 9 })

// Çizgi düzgün görünsün diye sık aralıklarla hesaplanır
const LINE = Array.from({ length: 81 }, (_, i) => toScreen(i / 10)).map(({ x, y }) => `${x},${y}`).join(' ')

// Açılış ekranı: grafik önce noktalara, sonra sayılara ve formüle dönüşür
export default function WelcomeAnimation() {
  return (
    <div aria-hidden="true" className="w-full max-w-lg">
      <svg viewBox="0 0 480 300" className="w-full">
        <path d="M30 20V290H460" fill="none" strokeWidth="2.5" className="stroke-ink" />
        <polyline points={LINE} pathLength={1} fill="none" strokeWidth="5" className="draw-line stroke-accent" />
        {POINTS.map((x, index) => (
          <circle
            key={x}
            cx={toScreen(x).x}
            cy={toScreen(x).y}
            r="7"
            strokeWidth="2.5"
            className="pop-in fill-marker stroke-ink"
            style={{ animationDelay: `${900 + index * 80}ms` }}
          />
        ))}
        {LABELED_POINTS.map((x, index) => (
          <text
            key={x}
            x={toScreen(x).x}
            y={toScreen(x).y + (x === 5 ? 32 : -18)}
            textAnchor="middle"
            className="num fade-up fill-ink text-lg font-semibold"
            style={{ animationDelay: `${1700 + index * 150}ms` }}
          >
            {x}; {sine(x).toFixed(1)}
          </text>
        ))}
      </svg>
      <p className="fade-up mt-4 text-center text-2xl font-semibold" style={{ animationDelay: '2200ms' }}>
        <span className="marker px-2" style={{ animationDelay: '2300ms' }}>y = 10·sin(x) + 15</span>
      </p>
    </div>
  )
}
