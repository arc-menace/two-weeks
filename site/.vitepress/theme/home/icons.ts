// The app's vendored Font Awesome icons (src/assets/icons), inlined as markup. Named one by one:
// a glob would bundle the whole set.
import bars from '../../../../src/assets/icons/bars.svg?raw'
import bookmark from '../../../../src/assets/icons/bookmark.svg?raw'
import check from '../../../../src/assets/icons/check.svg?raw'
import circleCheck from '../../../../src/assets/icons/circle-check.svg?raw'
import circleNotch from '../../../../src/assets/icons/circle-notch.svg?raw'
import copy from '../../../../src/assets/icons/copy.svg?raw'
import envelope from '../../../../src/assets/icons/envelope.svg?raw'
import ghost from '../../../../src/assets/icons/ghost.svg?raw'
import hourglassHalf from '../../../../src/assets/icons/hourglass-half.svg?raw'
import language from '../../../../src/assets/icons/language.svg?raw'
import link from '../../../../src/assets/icons/link.svg?raw'
import lock from '../../../../src/assets/icons/lock.svg?raw'
import magnifyingGlass from '../../../../src/assets/icons/magnifying-glass.svg?raw'
import minus from '../../../../src/assets/icons/minus.svg?raw'
import moon from '../../../../src/assets/icons/moon.svg?raw'
import phone from '../../../../src/assets/icons/phone.svg?raw'
import robot from '../../../../src/assets/icons/robot.svg?raw'
import rocket from '../../../../src/assets/icons/rocket.svg?raw'
import shareNodes from '../../../../src/assets/icons/share-nodes.svg?raw'
import star from '../../../../src/assets/icons/star.svg?raw'
import sun from '../../../../src/assets/icons/sun.svg?raw'
import triangleExclamation from '../../../../src/assets/icons/triangle-exclamation.svg?raw'
import userTie from '../../../../src/assets/icons/user-tie.svg?raw'
import xmark from '../../../../src/assets/icons/xmark.svg?raw'

export const ICONS = {
    bars,
    bookmark,
    check,
    'circle-check': circleCheck,
    'circle-notch': circleNotch,
    copy,
    envelope,
    ghost,
    'hourglass-half': hourglassHalf,
    language,
    link,
    lock,
    'magnifying-glass': magnifyingGlass,
    minus,
    moon,
    phone,
    robot,
    rocket,
    'share-nodes': shareNodes,
    star,
    sun,
    'triangle-exclamation': triangleExclamation,
    'user-tie': userTie,
    xmark,
} as const

export type IconName = keyof typeof ICONS
