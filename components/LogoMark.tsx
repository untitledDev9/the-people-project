/** The 5K mark (same drawing as app/icon.svg). `tone="light"` is for dark backgrounds. */
export function LogoMark({ tone = "dark", className = "size-12" }: { tone?: "dark" | "light"; className?: string }) {
  const light = tone === "light";
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="5K logo" className={className}>
      <rect width="64" height="64" rx="12" className={light ? "fill-paper" : "fill-ink"} />
      <text x="32" y="43" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="30" fontWeight="700" className={light ? "fill-ink" : "fill-paper"}>
        5K
      </text>
      <rect x="14" y="48" width="36" height="3" rx="1.5" className="fill-ember" />
    </svg>
  );
}
