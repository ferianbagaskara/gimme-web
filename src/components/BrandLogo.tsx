export function BrandLogo() {
  return (
    <div className="flex items-center gap-1.5 select-none sm:gap-2.5">
      <svg
        width="36"
        height="24"
        viewBox="0 0 64 42"
        fill="none"
        aria-hidden="true"
        className="h-[19px] w-[28px] shrink-0 sm:h-6 sm:w-9"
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
      <span className="text-[14px] font-bold leading-none tracking-tight text-ink sm:text-[17px]">
        Gimerra
      </span>
    </div>
  );
}
