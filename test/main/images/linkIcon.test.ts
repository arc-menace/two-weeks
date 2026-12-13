// A profile link's icon is looked up on its site's home and handed back as a data URL.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GetLinkIcon } from '../../../src/main/images/linkIcon'
import { lookUpSiteIcon } from '../../../src/main/images/siteIcon'
import { PNG_BYTES } from '../helpers/factories'

vi.mock('../../../src/main/images/siteIcon', () => ({ lookUpSiteIcon: vi.fn() }))
const lookUp = vi.mocked(lookUpSiteIcon)

beforeEach(() => {
    lookUp.mockReset()
    lookUp.mockResolvedValue({ bytes: PNG_BYTES, blocked: false })
})

describe('GetLinkIcon', () => {
    it("asks the site's home rather than the profile page", async () => {
        await GetLinkIcon('linkedin.com/in/jane?trk=x')
        expect(lookUp).toHaveBeenCalledWith('https://linkedin.com')
    })

    it('hands the icon back as a data URL of its sniffed type', async () => {
        const icon = await GetLinkIcon('https://github.com/jane')
        expect(icon).toBe(`data:image/png;base64,${Buffer.from(PNG_BYTES).toString('base64')}`)
    })

    it('is null when the site has no icon, or its bytes are not an image', async () => {
        lookUp.mockResolvedValueOnce({ bytes: null, blocked: false })
        expect(await GetLinkIcon('https://jane.dev')).toBeNull()
        lookUp.mockResolvedValueOnce({ bytes: new TextEncoder().encode('<html>'), blocked: false })
        expect(await GetLinkIcon('https://jane.dev')).toBeNull()
    })

    it('looks nothing up for text that is not a link', async () => {
        expect(await GetLinkIcon('not a link')).toBeNull()
        expect(lookUp).not.toHaveBeenCalled()
    })
})
