// Iconițele site-ului, desenate (fontul nu are ✓ și săgeți, iar un font de rezervă ar arăta altfel pe fiecare sistem).
// Toate sunt decorative (aria-hidden): sensul îl dă textul de lângă ele.

const paths = {
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
  cross: <path d="M5.5 5.5l9 9m0-9l-9 9" />,
  dash: <path d="M5.5 10h9" />,
  back: <path d="M12 4.5L6.5 10l5.5 5.5" />,
  next: <path d="M8 4.5l5.5 5.5L8 15.5" />,
  sun: (
    <>
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 2.2v1.6M10 16.2v1.6M2.2 10h1.6M16.2 10h1.6M4.5 4.5l1.1 1.1M14.4 14.4l1.1 1.1M4.5 15.5l1.1-1.1M14.4 5.6l1.1-1.1" />
    </>
  ),
  moon: <path d="M15.8 12.6A6.6 6.6 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4z" />,
  auto: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 3v14a7 7 0 0 0 0-14z" fill="currentColor" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="9" width="11" height="8" rx="1.8" />
      <path d="M7 9V6.8a3 3 0 0 1 6 0V9" />
    </>
  ),
  download: <path d="M10 3.5v9m-4-4l4 4 4-4M4 16h12" />,
  up: <path d="M10 15.5v-11m-5 5l5-5 5 5" />,
  down: <path d="M10 4.5v11m-5-5l5 5 5-5" />,
  copy: (
    <>
      <rect x="7.2" y="7.2" width="9.3" height="9.3" rx="1.8" />
      <path d="M12.8 7.2V5.3a1.8 1.8 0 0 0-1.8-1.8H5.3a1.8 1.8 0 0 0-1.8 1.8V11a1.8 1.8 0 0 0 1.8 1.8h1.9" />
    </>
  ),
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 18, strokeWidth = 2 }: { name: IconName; size?: number; strokeWidth?: number }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  )
}
