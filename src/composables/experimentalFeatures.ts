// Shows the settings of features still being worked on (sc-823). Off everywhere, dev included, so a dev build
// shows what users see. Per machine, as what it shows is, so it lives in localStorage.
import { persisted } from './persisted'

export const experimentalFeaturesEnabled = persisted(
    'experimentalFeaturesEnabled',
    (stored) => stored === true,
)
