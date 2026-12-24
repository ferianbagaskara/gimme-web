export function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="36"
        height="24"
        viewBox="0 0 64 42"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="3"
          width="60"
          height="36"
          rx="18"
          className="fill-ink"
        />
        <rect x="17" y="12" width="6" height="18" rx="2" className="fill-surface" />
        <rect x="11" y="18" width="18" height="6" rx="2" className="fill-surface" />
        <circle cx="44" cy="21" r="8" fill="#FF8A4C" />
      </svg>
      <div className="leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-ink">Gimme</div>
        <div className="text-[11px] font-medium text-muted">Game of Me</div>
      </div>
    </div>
  );
}
