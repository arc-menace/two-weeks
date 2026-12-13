// Bounds on the user's numeric settings. The forms and UpdateUser both use
// these, so a wrong rule here lets a bad value into the user record.
import { describe, expect, it } from 'vitest'
import {
    MAX_GHOSTED_AFTER_DAYS,
    MAX_GOAL_COUNT,
    isValidGhostDays,
    isValidGoalCount,
} from '../../src/shared/userSettings'

describe('isValidGoalCount', () => {
    it.each<[string | number | null, boolean]>([
        [1, true],
        [10, true],
        [MAX_GOAL_COUNT, true],
        ['7', true],
        [' 7 ', true],
        [0, false],
        ['0', false],
        [-3, false],
        [MAX_GOAL_COUNT + 1, false],
        [2.5, false],
        ['2.5', false],
        ['abc', false],
        [Number.NaN, false],
        [Infinity, false],
        ['', false],
        [null, false],
    ])('for %j is %s', (count, valid) => {
        expect(isValidGoalCount(count)).toBe(valid)
    })
})

describe('isValidGhostDays', () => {
    it.each<[string | number | null, boolean]>([
        [1, true],
        [30, true],
        [MAX_GHOSTED_AFTER_DAYS, true],
        ['45', true],
        [0, false],
        [MAX_GHOSTED_AFTER_DAYS + 1, false],
        [-1, false],
        [1.5, false],
        ['soon', false],
        ['', false],
        [null, false],
    ])('for %j is %s', (days, valid) => {
        expect(isValidGhostDays(days)).toBe(valid)
    })
})
