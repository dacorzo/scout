/** Scout binoculars mark (lime). Size via width/height; keeps the 1190×1035 aspect. */
export function ScoutMark({ width = 30, height = 26 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="370 445 1190 1035" aria-hidden="true">
      <g fill="#abeb68">
        <path d="M596 596V523Q596 449 670 449H744Q818 449 818 523V596Z" />
        <path d="M1113 596V523Q1113 449 1187 449H1260Q1334 449 1334 523V596Z" />
        <rect x="891" y="670" width="148" height="370" />
        <path d="M818 670V1404Q818 1476 744 1476H449Q375 1476 375 1404V1270Q375 1155 440 1048Q490 965 497 873L515 735Q525 670 590 670Z" />
        <path d="M1113 670V1404Q1113 1476 1187 1476H1482Q1556 1476 1556 1404V1270Q1556 1155 1491 1048Q1441 965 1434 873L1416 735Q1406 670 1341 670Z" />
      </g>
    </svg>
  );
}
