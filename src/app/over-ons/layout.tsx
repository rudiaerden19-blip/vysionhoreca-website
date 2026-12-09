import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: "Over Vysion kassa",
  description:
    "Vysion kassa: alles-in-één voor ondernemers — touchscreen kassa (POS), online bestelplatform, kassahardware, reserveringen, keukenscherm en rapporten. België & Nederland.",
  openGraph: {
    title: "Over ons | Vysion kassa",
    description:
      'Van kassa en bestelplatform tot hardware en rapporten — één team.',
    url: '/over-ons',
    images: [{ url: '/images/reservation-platform-1.png'}],
  },
  alternates: {
    canonical: '/over-ons',
  },
}

export default function OverOnsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
