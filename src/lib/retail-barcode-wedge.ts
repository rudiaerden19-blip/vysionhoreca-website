/**
 * USB/Bluetooth-handscanner typt als een toetsenbord.
 * De tekens komen vaak sneller dan een mens typt, en eindigen op Enter of Tab.
 * Zonder Enter wachten we kort en nemen we de burst toch aan.
 */

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g

/** Lijkt op AZERTY-mismatch: scanner US, OS levert accenten in plaats van cijfers. */
const GARBLED_SCAN_PATTERN = /[àâäéèêëïîôùûüç§µ£€'"&]/i

export function normalizeRetailWedgeCode(raw: string): string {
  return raw.replace(CONTROL_CHARS, '').trim()
}

export function isPlausibleRetailScanCode(raw: string): boolean {
  const code = normalizeRetailWedgeCode(raw)
  if (code.length < 3) return false
  const digitsOnly = code.replace(/\D/g, '')
  if (digitsOnly.length >= 8 && digitsOnly.length <= 20 && /^[\d\s]+$/.test(code.replace(/\s/g, ''))) {
    return true
  }
  if (!/^[A-Za-z0-9\-_.]+$/.test(code) || code.length > 48) return false
  if (GARBLED_SCAN_PATTERN.test(code)) return false
  return true
}

/**
 * USB-scanners emuleren een **US**-toetsenbord; bij AZERTY geeft `event.key` foute tekens
 * (&é"' i.p.v. 1234). `event.code` is layout-onafhankelijk.
 */
export function wedgeCharFromKeyboardEvent(
  e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey' | 'altKey'>,
): string | null {
  if (e.altKey) return null
  const { code, shiftKey } = e

  if (code.startsWith('Digit') && code.length === 6) {
    return code.charAt(5)
  }

  if (code.startsWith('Numpad')) {
    const tail = code.slice(6)
    if (tail.length === 1 && /\d/.test(tail)) return tail
    if (code === 'NumpadDecimal') return shiftKey ? '.' : ','
    if (code === 'NumpadSubtract') return '-'
  }

  if (code.startsWith('Key') && code.length === 4) {
    const base = code.charAt(3)
    return shiftKey ? base.toUpperCase() : base.toLowerCase()
  }

  const shifted: Record<string, [string, string]> = {
    Minus: ['-', '_'],
    Equal: ['=', '+'],
    BracketLeft: ['[', '{'],
    BracketRight: [']', '}'],
    Backslash: ['\\', '|'],
    Semicolon: [';', ':'],
    Quote: ["'", '"'],
    Comma: [',', ';'],
    Period: ['.', ':'],
    Slash: ['/', '?'],
    Backquote: ['`', '~'],
  }
  const pair = shifted[code]
  if (pair) return shiftKey ? pair[1] : pair[0]

  if (e.key.length === 1 && /^[\x20-\x7A]$/.test(e.key)) return e.key
  return null
}

export type RetailWedgePushResult = 'ignore' | 'buffer' | 'consumed'

export function createRetailWedgeSession(opts: {
  onScan: (code: string) => void
  charGapMs?: number
  flushDelayMs?: number
  minEnterLength?: number
  minBurstLength?: number
}) {
  const charGapMs = opts.charGapMs ?? 280
  const flushDelayMs = opts.flushDelayMs ?? 160
  const minEnterLength = opts.minEnterLength ?? 3
  const minBurstLength = opts.minBurstLength ?? 6

  let buffer = ''
  let lastAt = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  function clearTimer() {
    if (timer != null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function take(minLength: number) {
    clearTimer()
    const code = normalizeRetailWedgeCode(buffer)
    buffer = ''
    lastAt = 0
    if (code.length >= minLength) opts.onScan(code)
  }

  function pushKey(key: string, now = Date.now()): RetailWedgePushResult {
    if (key === 'Enter' || key === 'NumpadEnter' || key === 'Tab') {
      take(minEnterLength)
      return 'consumed'
    }
    if (key.length !== 1) return 'ignore'
    if (lastAt > 0 && now - lastAt > charGapMs) {
      buffer = ''
      clearTimer()
    }
    buffer += key
    lastAt = now
    clearTimer()
    timer = setTimeout(() => take(minBurstLength), flushDelayMs)
    return 'buffer'
  }

  return {
    pushKey,
    pushKeyboardEvent(e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey' | 'altKey'>, now = Date.now()) {
      if (e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Tab') {
        return pushKey(e.key === 'NumpadEnter' ? 'Enter' : e.key, now)
      }
      const ch = wedgeCharFromKeyboardEvent(e)
      if (!ch) return 'ignore'
      return pushKey(ch, now)
    },
    dispose() {
      clearTimer()
      buffer = ''
    },
  }
}
