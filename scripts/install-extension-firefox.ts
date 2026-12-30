// Registers this checkout's CLI as the Firefox extension's native messaging host, so the
// extension in extension/web/ can reach the dev app: `npm run extension:firefox`
// (`-- --remove` undoes it). See docs/extension.md.
import path from 'node:path'
import { REPO } from './native-host-command'
import { installHost, removeHost } from './register-native-host'

const HOST_FOLDER = 'firefox-host'

if (process.argv.includes('--remove')) removeHost(HOST_FOLDER, ['firefox'])
else {
    installHost(HOST_FOLDER, ['firefox'])
    console.log(
        `Now load ${path.join(REPO, 'extension/web/manifest.json')} from about:debugging > This Firefox > Load Temporary Add-on.`,
    )
}
