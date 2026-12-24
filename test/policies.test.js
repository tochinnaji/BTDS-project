import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createIngestionRateLimiter,
  hashApiKey,
  isActiveApiKey,
  isRoleAllowed,
  isTimestampWithinReplayWindow,
  maxEventsPerMinute,
  nextDeliveryState,
  replayWindowMs,
} from '../server/policies.js'

test('API keys are hashed consistently and revoked keys are inactive', () => {
  const apiKey = 'wdc_live_example_key'

  assert.equal(hashApiKey(apiKey), hashApiKey(apiKey))
  assert.notEqual(hashApiKey(apiKey), hashApiKey(`${apiKey}_different`))
  assert.equal(isActiveApiKey({ id: 'key-1', revoked_at: null }), true)
  assert.equal(isActiveApiKey({ id: 'key-1', revoked_at: new Date().toISOString() }), false)
  assert.equal(isActiveApiKey(null), false)
})

test('ingestion rate limiting is separate per API key and resets after its window', () => {
  let now = 1_000
  const allowIngestion = createIngestionRateLimiter({ limit: 2, windowMs: 60_000, now: () => now })

  assert.equal(allowIngestion('key-a').allowed, true)
  assert.equal(allowIngestion('key-a').allowed, true)
  assert.equal(allowIngestion('key-a').allowed, false)
  assert.equal(allowIngestion('key-b').allowed, true)

  now += 60_000
  assert.equal(allowIngestion('key-a').allowed, true)
  assert.equal(maxEventsPerMinute, 60)
})

test('replay protection accepts current timestamps and rejects stale or invalid ones', () => {
  const now = Date.UTC(2026, 11, 24, 12, 0, 0)

  assert.equal(isTimestampWithinReplayWindow(new Date(now).toISOString(), now), true)
  assert.equal(isTimestampWithinReplayWindow(new Date(now - replayWindowMs).toISOString(), now), true)
  assert.equal(isTimestampWithinReplayWindow(new Date(now - replayWindowMs - 1).toISOString(), now), false)
  assert.equal(isTimestampWithinReplayWindow('not-a-date', now), false)
  assert.equal(isTimestampWithinReplayWindow('', now), false)
})

test('retry scheduling moves failures through pending retries before final failure', () => {
  const now = Date.UTC(2026, 11, 24, 12, 0, 0)

  const firstFailure = nextDeliveryState({ attempts: 0, succeeded: false, now })
  assert.deepEqual(firstFailure, { attempts: 1, status: 'pending', nextAttemptAt: new Date(now + 60_000) })

  const finalFailure = nextDeliveryState({ attempts: 3, succeeded: false, now })
  assert.deepEqual(finalFailure, { attempts: 4, status: 'failed', nextAttemptAt: null })

  const success = nextDeliveryState({ attempts: 1, succeeded: true, now })
  assert.deepEqual(success, { attempts: 2, status: 'delivered', nextAttemptAt: null })
})

test('roles enforce the intended workspace permissions', () => {
  assert.equal(isRoleAllowed('owner', ['owner', 'admin']), true)
  assert.equal(isRoleAllowed('admin', ['owner', 'admin']), true)
  assert.equal(isRoleAllowed('developer', ['owner', 'admin']), false)
  assert.equal(isRoleAllowed('developer', ['owner', 'admin', 'developer']), true)
  assert.equal(isRoleAllowed('viewer', ['owner', 'admin', 'developer']), false)
})
