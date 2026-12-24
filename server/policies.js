import crypto from 'crypto'

export const maxEventsPerMinute = 60
export const replayWindowMs = 5 * 60 * 1000
export const retryDelaysSeconds = [60, 5 * 60, 30 * 60]

export function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(apiKey).digest('hex')
}

export function isActiveApiKey(apiKey) {
  return Boolean(apiKey && !apiKey.revoked_at)
}

export function isTimestampWithinReplayWindow(timestamp, now = Date.now()) {
  const parsedTimestamp = Date.parse(timestamp || '')
  return Number.isFinite(parsedTimestamp) && Math.abs(now - parsedTimestamp) <= replayWindowMs
}

export function createIngestionRateLimiter({ limit = maxEventsPerMinute, windowMs = 60_000, now = () => Date.now() } = {}) {
  const entries = new Map()

  return (apiKeyId) => {
    const currentTime = now()
    const entry = entries.get(apiKeyId)
    if (!entry || currentTime >= entry.resetAt) {
      const resetAt = currentTime + windowMs
      entries.set(apiKeyId, { count: 1, resetAt })
      return { allowed: true, resetAt }
    }
    if (entry.count >= limit) return { allowed: false, resetAt: entry.resetAt }
    entry.count += 1
    return { allowed: true, resetAt: entry.resetAt }
  }
}

export function isRoleAllowed(role, allowedRoles) {
  return allowedRoles.includes(role)
}

export function nextDeliveryState({ attempts, succeeded, now = Date.now() }) {
  const nextAttemptNumber = attempts + 1
  const retryDelay = retryDelaysSeconds[nextAttemptNumber - 1]

  return {
    attempts: nextAttemptNumber,
    status: succeeded ? 'delivered' : retryDelay ? 'pending' : 'failed',
    nextAttemptAt: !succeeded && retryDelay ? new Date(now + retryDelay * 1000) : null,
  }
}
