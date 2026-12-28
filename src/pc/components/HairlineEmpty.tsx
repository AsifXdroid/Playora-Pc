// Hairline signature empty state (one moment, never in lists):
// clean line figure that leans a few pixels toward the cursor.
// Rules borrowed from lucasmarkes/hairline: hit areas never move,
// stagger by distance, no words inside the figure, quiet by default.
// The text and action live outside the figure. Reduced-motion and
// low-perf modes freeze it via .hairline-art in index.css.

import { useRef } from 'react'

interface HairlineEmptyProps {
  title: string
  body: string
  actionLabel?: string
  onAction?: () => void
}

export function HairlineEmpty({ title, body, actionLabel, onAction }: HairlineEmptyProps) {
  const ref = useRef<HTMLDivElement | null>(null)

  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const x = ((e.clientX - r.left) / r.width - 0.5) * 10
        const y = ((e.clientY - r.top) / r.height - 0.5) * 6
        el.style.setProperty('--hl-x', `${x.toFixed(1)}px`)
        el.style.setProperty('--hl-y', `${y.toFixed(1)}px`)
      }}
      onMouseLeave={() => {
        ref.current?.style.setProperty('--hl-x', '0px')
        ref.current?.style.setProperty('--hl-y', '0px')
      }}
      className="hairline-empty mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center"
    >
      <svg
        viewBox="0 0 220 120"
        aria-hidden="true"
        className="hairline-art mb-6 h-28 w-52"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Screen */}
        <rect x="58" y="14" width="104" height="62" rx="4" stroke="rgba(255,255,255,0.34)" />
        <rect x="68" y="24" width="84" height="42" rx="2" stroke="rgba(255,255,255,0.14)" />
        {/* Play triangle — the one red line */}
        <path d="M102 34 L126 45 L102 56 Z" stroke="var(--pc-accent)" strokeWidth="1.6" />
        {/* Projection lines to the seats */}
        <path d="M58 76 L22 104" stroke="rgba(255,255,255,0.16)" />
        <path d="M162 76 L198 104" stroke="rgba(255,255,255,0.16)" />
        <path d="M110 76 L110 96" stroke="rgba(255,255,255,0.10)" />
        {/* Seat rows */}
        <path d="M34 104 H186" stroke="rgba(255,255,255,0.26)" />
        <path d="M52 112 H168" stroke="rgba(255,255,255,0.14)" />
      </svg>
      <p className="text-[15px] font-semibold text-white">{title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{body}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="t-press mt-5 h-10 rounded-lg bg-white px-5 text-sm font-semibold text-[#0a0908] transition-colors duration-150 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}
