export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#111" />
      <path d="M16 7c0 0-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z" fill="#fff" />
    </svg>
  );
}
