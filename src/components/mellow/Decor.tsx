/** Delicate sage leaf line illustration. */
export function LeafLine({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 40" fill="none" className={className} aria-hidden>
      <path
        d="M8 30 C 40 30, 70 26, 112 12"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {[24, 44, 64, 84].map((x, i) => (
        <g key={x}>
          <path
            d={`M${x} ${29 - i * 3} q 6 -12 16 -12 q -4 10 -16 12z`}
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <path
            d={`M${x + 4} ${30 - i * 3} q 8 8 17 5 q -7 -7 -17 -5z`}
            stroke="currentColor"
            strokeWidth="0.9"
          />
        </g>
      ))}
    </svg>
  );
}

/** Soft botanical shadow cast from a window, plus an organic beige shape. */
export function AmbientBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <svg
        viewBox="0 0 200 300"
        className="absolute -left-10 top-6 h-72 w-52 text-cocoa opacity-[0.025]"
      >
        <path
          d="M20 300 C 60 200, 80 120, 150 10"
          stroke="currentColor"
          strokeWidth="3"
          fill="none"
        />
        {[60, 110, 160, 210, 250].map((y, i) => (
          <ellipse
            key={y}
            cx={i % 2 ? 120 - i * 8 : 70 + i * 6}
            cy={y}
            rx="30"
            ry="10"
            transform={`rotate(${i % 2 ? -35 : 30} 100 ${y})`}
            fill="currentColor"
          />
        ))}
      </svg>
    </div>
  );
}
