// Registers this checkout's CLI as the Firefox extension's native messaging host, so the
// extension in extension/web/ can reach the dev app: `npm run extension:firefox`
// (`-- --remove` undoes it). See docs/extension.md.
import path from 'node:path'
import { FIREFOX_EXTENSION_ID } from '../src/cli/nativeHost'
import { REPO } from './native-host-command'
import { installHost, removeHost, type Browser } from './register-native-host'

const HOST_FOLDER = 'firefox-host'
const FIREFOX: Browser = {
    name: 'Firefox',
    registry: 'Mozilla',
    mac: 'Library/Application Support/Mozilla/NativeMessagingHosts',
    linux: '.mozilla/native-messaging-hosts',
}

if (process.argv.includes('--remove')) removeHost(HOST_FOLDER, [FIREFOX])
else {
    installHost(HOST_FOLDER, [FIREFOX], { allowed_extensions: [FIREFOX_EXTENSION_ID] })
    console.log(
        `Now load ${path.join(REPO, 'extension/web/manifest.json')} from about:debugging > This Firefox > Load Temporary Add-on.`,
    )
}
