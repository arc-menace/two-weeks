// Main starts the clock at launch; each test gets a fresh one so stamps can't carry between tests.
import { beforeEach } from 'vitest'
import { useRealClock } from './clock'

// Also now, for a beforeAll that writes before the first beforeEach.
useRealClock()
beforeEach(useRealClock)
