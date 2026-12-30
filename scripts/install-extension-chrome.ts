// Registers this checkout's CLI as the Chrome and Edge extension's native messaging host, so the
// extension in extension/web/ can reach the dev app: `npm run extension:chrome`
// (`-- --remove` undoes it). See docs/extension.md.
import path from 'node:path'
import { CHROMIUM_EXTENSION_ID } from '../src/cli/nativeHost'
import { REPO } from './native-host-command'
import { installHost, removeHost, type Browser } from './register-native-host'

const HOST_FOLDER = 'chrome-host'
// Both, whichever is installed.
const BROWSERS: Browser[] = [
    {
        name: 'Chrome',
        registry: 'Google\\Chrome',
        mac: 'Library/Application Support/Google/Chrome/NativeMessagingHosts',
        linux: '.config/google-chrome/NativeMessagingHosts',
    },
    {
        name: 'Edge',
        registry: 'Microsoft\\Edge',
        mac: 'Library/Application Support/Microsoft Edge/NativeMessagingHosts',
        linux: '.config/microsoft-edge/NativeMessagingHosts',
    },
]

if (process.argv.includes('--remove')) removeHost(HOST_FOLDER, BROWSERS)
else {
    installHost(HOST_FOLDER, BROWSERS, {
        allowed_origins: [`chrome-extension://${CHROMIUM_EXTENSION_ID}/`],
    })
    console.log(
        `Now open chrome://extensions or edge://extensions, turn on Developer mode, pick "Load unpacked" and choose ${path.join(REPO, 'extension/web')}.`,
    )
}
