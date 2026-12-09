import { NextRequest, NextResponse } from 'next/server'
import { assertInternalToolAccess } from '@/lib/api-internal-tool-gate'

/** Legacy internal tool (bedrijfsanalyse-tabellen). Module verwijderd — endpoint blijft voor compat. */
export async function POST(request: NextRequest) {
  const gate = await assertInternalToolAccess(request)
  if (!gate.ok) {
    return NextResponse.json(gate.json, { status: gate.status })
  }
  return NextResponse.json({ success: true, message: 'No-op (business analysis module removed)' })
}

export async function GET(request: NextRequest) {
  const gate = await assertInternalToolAccess(request)
  if (!gate.ok) {
    return NextResponse.json(gate.json, { status: gate.status })
  }
  return NextResponse.json({ tables: {} })
}