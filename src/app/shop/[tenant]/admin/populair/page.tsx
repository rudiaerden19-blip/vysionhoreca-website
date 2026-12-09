import { redirect } from 'next/navigation'

/** Populaire-items-rapport verwijderd — redirect naar rapporten-overzicht. */
export default function AdminPopulairRemovedPage({
  params,
}: {
  params: { tenant: string }
}) {
  redirect(`/shop/${params.tenant}/admin/rapporten/overzicht`)
}