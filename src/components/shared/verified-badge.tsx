const sizes = { sm: 16, md: 19, lg: 26 };

/** The blue tick shown beside the name of a verified person or company. */
export function VerifiedBadge({ size = "sm", className = "" }: { size?: keyof typeof sizes; className?: string }) {
  return (
    <svg
      width={sizes[size]}
      height={sizes[size]}
      viewBox="0 0 24 24"
      role="img"
      aria-label="Verified"
      className={`inline-block shrink-0 align-[-0.18em] ${className}`}
    >
      <title>Verified by Xedruo Career</title>
      <path
        fill="#1D7CF2"
        d="M12 1.2l2.62 2.05 3.3-.36 1.29 3.06 3.06 1.29-.36 3.3L23.96 13l-2.05 2.62.36 3.3-3.06 1.29-1.29 3.06-3.3-.36L12 24.96l-2.62-2.05-3.3.36-1.29-3.06-3.06-1.29.36-3.3L.04 13l2.05-2.46-.36-3.3 3.06-1.29 1.29-3.06 3.3.36z"
        transform="translate(0 -1.05)"
      />
      <path fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M7.4 12.3l3.1 3.1 6.1-6.5" />
    </svg>
  );
}
