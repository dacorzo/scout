type ScoutLogoProps = {
  className?: string;
  color?: string;
};

/** Binoculars mark + "scout" wordmark. Flat, single color — no shadows or gradients. */
export function ScoutLogo({ className, color = "#abeb68" }: ScoutLogoProps) {
  return (
    <div
      className={`flex items-center gap-2 ${className ?? ""}`}
      style={{ color }}
      aria-label="Scout"
      role="img"
    >
      <svg
        viewBox="0 0 32 26"
        className="h-7 w-auto"
        fill="currentColor"
        aria-hidden
      >
        {/* eyepieces */}
        <rect x="4" y="1" width="8" height="9" rx="2" />
        <rect x="20" y="1" width="8" height="9" rx="2" />
        {/* bridge */}
        <rect x="11" y="9" width="10" height="5" rx="1.5" />
        {/* barrels with lenses cut out */}
        <path
          fillRule="evenodd"
          d="M8 7a8 8 0 1 1 0 16A8 8 0 0 1 8 7Zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
          transform="translate(0 1)"
        />
        <path
          fillRule="evenodd"
          d="M24 7a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
          transform="translate(0 1)"
        />
      </svg>
      <span className="text-[28px] leading-none font-extrabold tracking-[-0.04em]">
        scout
      </span>
    </div>
  );
}
