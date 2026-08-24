/**
 * 内联 SVG 图标（16×16，currentColor），避免额外依赖。
 */
import type { SVGProps } from 'react'

function base(props: SVGProps<SVGSVGElement>, children: React.ReactNode, fill = false): React.ReactElement {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      aria-hidden
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  )
}

export function CalendarIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <rect x="1.75" y="2.75" width="12.5" height="11" rx="2" />
      <path d="M1.75 6h12.5M5 1.5v2.5M11 1.5v2.5" />
    </>
  ))
}

export function PlusIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M8 3v10M3 8h10" />)
}

export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M3.5 8.5l3 3 6-6.5" />)
}

export function ArchiveIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M2.5 4.5h11l-1.1 8a1.25 1.25 0 0 1-1.24 1.1H4.84a1.25 1.25 0 0 1-1.24-1.1l-1.1-8z" />
      <path d="M1.75 4.5h12.5M6 4.5V2.75h4V4.5M8 8v3.5" />
    </>
  ))
}

export function MoreIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <circle cx="4" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
    </>
  ))
}

export function GripIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <circle cx="5" cy="4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11" cy="4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="5" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11" cy="12" r="0.9" fill="currentColor" stroke="none" />
    </>
  ))
}

export function StarIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M8 1.75l1.9 3.85 4.25.62-3.07 3 0.73 4.23L8 11.4l-3.81 2.05 0.73-4.23-3.07-3 4.25-.62L8 1.75z" />)
}

export function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M4 4l8 8M12 4l-8 8" />)
}

export function TrashIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M2.75 4.25h10.5M6.5 4.25V3a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v1.25" />
      <path d="M4 4.25l.6 8a1.25 1.25 0 0 0 1.24 1.14h4.32a1.25 1.25 0 0 0 1.24-1.14l.6-8" />
    </>
  ))
}

export function ChevronLeftIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M10 3.5L5.5 8l4.5 4.5" />)
}

export function ChevronRightIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M6 3.5L10.5 8 6 12.5" />)
}

export function DownloadIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M8 2.5v7M5 7l3 3 3-3M2.75 12.75h10.5" />)
}

export function UploadIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, <path d="M8 10.5v-7M5 6l3-3 3 3M2.75 12.75h10.5" />)
}

export function IndentIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M3 3.5h10M3 12.5h10M9.5 6.5l2.25 1.5L9.5 9.5V6.5z" />
      <path d="M7 8h2.5" />
    </>
  ))
}

export function SubIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M3 8h2.5M3 12.5h2.5M3 3.5h2.5" />
      <rect x="7" y="2.5" width="6.25" height="3.25" rx="1" />
      <rect x="7" y="6.5" width="6.25" height="3.25" rx="1" />
      <rect x="7" y="10.5" width="6.25" height="3.25" rx="1" />
    </>
  ))
}

export function DocIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M4 1.75h5.25L13 5.5v8.75H4V1.75z" />
      <path d="M9 1.75v4h4M6.5 8h5M6.5 10.5h5" />
    </>
  ))
}

export function RefreshIcon(props: SVGProps<SVGSVGElement>) {
  return base(props, (
    <>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.61-3.89" />
      <path d="M13.5 1.75v3h-3" />
    </>
  ))
}
