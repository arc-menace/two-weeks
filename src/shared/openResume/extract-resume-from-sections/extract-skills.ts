import type { FeaturedSkill, ResumeSkills, ResumeSectionToLines } from '../types'
import { getSectionLinesByKeywords } from './lib/get-section-lines'
import { getBulletPointsFromLines, getDescriptionsLineIdx } from './lib/bullet-points'

export const extractSkills = (sections: ResumeSectionToLines) => {
    const lines = getSectionLinesByKeywords(sections, ['skill'])
    const descriptionsLineIdx = getDescriptionsLineIdx(lines) ?? 0
    const descriptionsLines = lines.slice(descriptionsLineIdx)
    const descriptions = getBulletPointsFromLines(descriptionsLines)

    const featuredSkills: FeaturedSkill[] = Array.from({ length: 6 }, () => ({
        skill: '',
        rating: 4,
    }))
    if (descriptionsLineIdx !== 0) {
        const featuredSkillsLines = lines.slice(0, descriptionsLineIdx)
        const featuredSkillsTextItems = featuredSkillsLines
            .flat()
            .filter((item) => item.text.trim())
            .slice(0, 6)
        featuredSkillsTextItems.forEach((item, i) => {
            featuredSkills[i]!.skill = item.text
        })
    }

    const skills: ResumeSkills = {
        featuredSkills,
        descriptions,
    }

    return { skills }
}
