/*
 * Product pictures drawn in code, so every water company gets clean images
 * without anyone's brand on them. A company's own uploaded photo replaces the
 * drawing (see ProductPicture).
 */

/** The product fields the pictures and labels need. */
export type ProductLike = { sku: string; isReturnable: boolean; sizeLitres: string | number };

export type Kind = "jar" | "bottle" | "pack" | "cups";

export function kindOf(p: ProductLike): Kind {
  if (/CUP|200ML/i.test(p.sku)) return "cups";
  if (/^CTN-/i.test(p.sku)) return "pack";
  if (p.isReturnable || Number(p.sizeLitres) >= 10) return "jar";
  return "bottle";
}

/** A short size label from the SKU: "19 L", "5 L", "1.5 L × 12", "500 ml × 24". */
export function sizeLabel(p: Pick<ProductLike, "sku" | "sizeLitres">) {
  const m = p.sku.match(/-([\d.]+)(ML|L)(?:x(\d+))?$/i);
  if (!m) return `${Number(p.sizeLitres)} L`;
  const unit = m[2]!.toUpperCase() === "ML" ? `${m[1]} ml` : `${m[1]} L`;
  return m[3] ? `${unit} × ${m[3]}` : unit;
}

const Drop = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-9C3-4 6-1 6 3a6 6 0 0 1-12 0c0-4 3-7 6-12z" fill="#fff" opacity=".95" />
);

function Jar() {
  return (
    <g>
      <rect x="44" y="6" width="32" height="12" rx="4" fill="#2470b5" />
      <path d="M50 18h20v10H50z" fill="#8fc2ec" />
      <path d="M30 34c0-6 8-8 30-8s30 2 30 8v76c0 6-8 8-30 8s-30-2-30-8z" fill="url(#jarBody)" />
      <path d="M30 52h60M30 92h60" stroke="#6eaee4" strokeWidth="3" opacity=".6" />
      <rect x="36" y="60" width="48" height="26" rx="6" fill="#2470b5" />
      <Drop x={60} y={74} />
      <path d="M38 38c4 10 4 50 0 64" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" fill="none" />
    </g>
  );
}

function Bottle({ x = 0, scale = 1 }: { x?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 0) scale(${scale})`} style={{ transformOrigin: "60px 118px" }}>
      <rect x="52" y="8" width="16" height="10" rx="3" fill="#2470b5" />
      <path d="M53 18h14l8 18v76c0 4-3 6-7 6H52c-4 0-7-2-7-6V36z" fill="url(#bottleBody)" />
      <rect x="45" y="58" width="30" height="24" rx="4" fill="#2470b5" />
      <Drop x={60} y={71} s={0.8} />
      <path d="M51 40c-1 20-1 50 0 66" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".55" fill="none" />
    </g>
  );
}

function Pack() {
  return (
    <g>
      <Bottle x={-26} scale={0.85} />
      <Bottle x={26} scale={0.85} />
      <Bottle x={0} scale={0.95} />
      <rect x="18" y="74" width="84" height="22" rx="6" fill="#2470b5" opacity=".92" />
      <Drop x={60} y={86} s={0.7} />
    </g>
  );
}

function Cups() {
  const cup = (x: number, y: number) => (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0h30l-4 34H4z" fill="url(#bottleBody)" />
      <rect x="-2" y="-4" width="34" height="6" rx="3" fill="#2470b5" />
    </g>
  );
  return (
    <g>
      <rect x="14" y="62" width="92" height="52" rx="8" fill="#2470b5" />
      <Drop x={60} y={92} />
      {cup(22, 30)}
      {cup(45, 24)}
      {cup(68, 30)}
    </g>
  );
}

export function ProductArt({ kind, className = "" }: { kind: Kind; className?: string }) {
  return (
    <svg viewBox="0 0 120 124" className={className} role="img" aria-hidden="true">
      <defs>
        <linearGradient id="jarBody" x1="0" x2="1">
          <stop offset="0" stopColor="#bfe0fb" />
          <stop offset=".55" stopColor="#7fb9ea" />
          <stop offset="1" stopColor="#4f9be0" />
        </linearGradient>
        <linearGradient id="bottleBody" x1="0" x2="1">
          <stop offset="0" stopColor="#d6ecfd" />
          <stop offset="1" stopColor="#8cc3ef" />
        </linearGradient>
      </defs>
      {kind === "jar" ? <Jar /> : kind === "pack" ? <Pack /> : kind === "cups" ? <Cups /> : <Bottle />}
    </svg>
  );
}

/* Line icons for the app. 24×24, stroke uses currentColor. */
const PATHS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  orders: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  cart: "M3 4h2l2.4 11h11l2-8H6.3M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  repeat: "M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 3-4.3-4.3",
  back: "M15 5l-7 7 7 7",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  pin: "M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  check: "M5 12l5 5 9-10",
  truck: "M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  grid: "M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3",
  bottle: "M9 2h6v3l2 3v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l2-3zM7 12h10",
  message: "M4 5h16v11H9l-5 4z",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  map: "M9 4l6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14",
  camera: "M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10",
  phone: "M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z",
  nav: "M3 11l18-8-8 18-2-8z",
  x: "M6 6l12 12M18 6L6 18",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  wheel: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3.2 10.6l6.9 1M13.9 11.6l6.9-1M12 14v7",
  pencil: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  wifiOff: "M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 10.7 5M12 20h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Water OS drop mark: white on blue backgrounds, or blue ("onLight") on white ones. */
export function Logo({ className = "size-20", onLight = false }: { className?: string; onLight?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M32 4C40 16 52 27 52 40a20 20 0 0 1-40 0C12 27 24 16 32 4z" fill={onLight ? "#3b8fd6" : "#fff"} />
      <path d="M32 18c5 8 12 14 12 22a12 12 0 0 1-12 12" stroke={onLight ? "#fff" : "#3b8fd6"} strokeWidth="5" strokeLinecap="round" fill="none" />
    </svg>
  );
}
