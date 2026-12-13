// Each test starts with the site queue empty and unspaced (siteQueue.ts).
import { beforeEach } from 'vitest'
import { unspacedSiteQueue } from './siteQueue'

unspacedSiteQueue()
beforeEach(unspacedSiteQueue)
