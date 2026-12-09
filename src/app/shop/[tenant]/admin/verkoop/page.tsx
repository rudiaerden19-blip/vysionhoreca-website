import { redirect } from 'next/navigation'

/** Verkoop-rapport verwijderd — redirect naar rapporten-overzicht. */
export default function AdminVerkoopRemovedPage({
  params,
}: {
  params: { tenant: string }
}) {
  redirect(`/shop/${params.tenant}/admin/rapporten/overzicht`)
}