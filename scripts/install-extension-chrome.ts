// Registers this checkout's CLI as the Chrome and Edge extension's native messaging host, so the
// extension in extension/web/ can reach the dev app: `npm run extension:chrome`
// (`-- --remove` undoes it). See docs/extension.md.
import path from 'node:path'
import type { Browser } from '../src/shared/browserExtension'
import { REPO } from './native-host-command'
import {
    CHROMIUM_HOST_FOLDER as HOST_FOLDER,
    installHost,
    removeHost,
} from './register-native-host'

// Both, whichever is installed.
const CHROMIUM: Browser[] = ['chrome', 'edge']

if (process.argv.includes('--remove')) removeHost(HOST_FOLDER, CHROMIUM)
else {
    installHost(HOST_FOLDER, CHROMIUM)
    console.log(
        `Now open chrome://extensions or edge://extensions, turn on Developer mode, pick "Load unpacked" and choose ${path.join(REPO, 'extension/web')}.`,
    )
}
