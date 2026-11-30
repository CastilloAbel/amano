interface BottleHandIconProps {
  className?: string
}

export function BottleHandIcon({ className }: BottleHandIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M18.5 6.5h7v5l3.5 3.5v20.5a4.5 4.5 0 0 1-4.5 4.5h-5a4.5 4.5 0 0 1-4.5-4.5V15l3.5-3.5v-5Z"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M18 11.5h8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M15 22h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M27 27.5c2.3-1.4 4.6-1.2 6.1.2l4.4 4.1c1.5 1.4 1.5 3.8.1 5.2-1.3 1.3-3.4 1.4-4.8.2l-4.1-3.4"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M33.2 27.8c1.1-.9 2.7-.8 3.7.2l4.1 4.2c1.1 1.1 1.1 2.9 0 4-.9 1-2.4 1.1-3.5.4"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  )
}
