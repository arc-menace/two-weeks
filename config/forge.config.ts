import type { ForgeConfig } from '@electron-forge/shared-types'
import { MakerSquirrel } from '@electron-forge/maker-squirrel'
import { MakerZIP } from '@electron-forge/maker-zip'
import { MakerDMG } from '@electron-forge/maker-dmg'
import { MakerDeb } from '@electron-forge/maker-deb'
import { MakerRpm, type MakerRpmConfig } from '@electron-forge/maker-rpm'
import { VitePlugin } from '@electron-forge/plugin-vite'
import { AutoUnpackNativesPlugin } from '@electron-forge/plugin-auto-unpack-natives'
import { FusesPlugin } from '@electron-forge/plugin-fuses'
import { FuseV1Options, FuseVersion } from '@electron/fuses'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildCli } from '../scripts/build-cli'
import {
    buildSafariExtension,
    buildSettingsAddon,
    safariSigning,
    signLocally,
} from '../scripts/build-safari-extension'
import { patchDevAppIcon } from '../scripts/dev-app-icon'
import { DMG_ICON_SIZE, DMG_ICONS, DMG_WINDOW } from '../scripts/dmg-layout'
import { writeNpmNotices } from '../scripts/generate-notices'
import { squirrelVersion } from '../scripts/squirrel-version'
import { appIconName, buildChannelFor } from '../src/shared/buildChannel'
import { SAFARI_EXTENSION_ID } from '../src/shared/safariExtension'

// MakerRpm only checks that the `rpmbuild` binary is on PATH, but building an rpm also
// needs a populated RPM database. Arch ships rpmbuild without one, so the maker always
// fails with "cannot open Packages database in /var/lib/rpm". Skip it where it can't work.
const canBuildRpm = existsSync('/var/lib/rpm')

// electron-installer-redhat's spec copies `usr/*` relative to rpmbuild's working directory. That was
// BUILD/, where it stages the files, until rpm 4.20 moved the working directory a level down, so the
// copy finds nothing. Same template with the path spelled out, which works on either side of that change.
// It also turns off rpmbuild's strip, which rewrites binaries and could drop the script injected into the CLI's.
// This runs for every forge command, so a missing optional package is left for the maker to report.
function rpmSpecTemplate(): string | undefined {
    const from = path.resolve('node_modules/electron-installer-redhat/resources/spec.ejs')
    if (!existsSync(from)) return undefined
    const template = readFileSync(from, 'utf8')
    const fixed = template.replace(' usr/* ', ' %{_topdir}/BUILD/usr/* ')
    if (fixed === template)
        throw new Error("electron-installer-redhat's spec no longer copies usr/*")
    const to = path.resolve('.generated/rpm-spec.ejs')
    mkdirSync(path.dirname(to), { recursive: true })
    writeFileSync(to, `%global __strip /bin/true\n${fixed}`)
    return to
}

// Signing is on only where these are set, which is the release workflow (docs/build.md, "Releases"), so
// a local make stays unsigned. The secrets themselves never reach this file: codesign finds the Developer
// ID in the keychain, and signtool's Azure dlib reads AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET.
const { APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID } = process.env
const osxNotarize =
    APPLE_ID && APPLE_APP_SPECIFIC_PASSWORD && APPLE_TEAM_ID
        ? { appleId: APPLE_ID, appleIdPassword: APPLE_APP_SPECIFIC_PASSWORD, teamId: APPLE_TEAM_ID }
        : undefined
const { AZURE_CODE_SIGNING_DLIB, AZURE_METADATA_JSON, SIGNTOOL_PATH } = process.env
// Azure Trusted Signing: the dlib sends each digest to the service, so no certificate file exists.
// One object for packager (the app's own files) and Squirrel (Setup.exe and Update.exe).
const windowsSign =
    AZURE_CODE_SIGNING_DLIB && AZURE_METADATA_JSON
        ? {
              ...(SIGNTOOL_PATH ? { signToolPath: SIGNTOOL_PATH } : {}),
              // An array, not one string: Squirrel's older @electron/windows-sign (1.x) splits a string
              // but keeps the quotes around a path, and signtool then finds no dlib and no certificate
              signWithParams: [
                  '/v',
                  '/dlib',
                  AZURE_CODE_SIGNING_DLIB,
                  '/dmdf',
                  AZURE_METADATA_JSON,
              ],
              timestampServer: 'http://timestamp.acs.microsoft.com',
              // The service takes SHA-256 only. packager and Squirrel each load their own copy of the
              // HASHES enum, so no one type fits both.
              hashes: ['sha256'] as never[],
          }
        : undefined

// From `npm run generate-icons`. Whatever is packaged is a beta or a stable build by its version, the same
// rule the running app uses; dev's own icon comes from patchDevAppIcon and windowIcon().
const { version } = JSON.parse(readFileSync(path.resolve('package.json'), 'utf8')) as {
    version: string
}
const appIcon = `./assets/app-icon/${appIconName(buildChannelFor(version, true))}`

// Both packagers link /usr/bin/two-weeks to `bin`, the app's own binary unless told otherwise. That name is the
// CLI's (docs/cli.md), so the menu entry starts the app by its full path instead.
const linuxCommands = {
    bin: 'resources/cli/two-weeks',
    desktopTemplate: path.resolve('config/linux/desktop.ejs'),
}
const afterInstall = path.resolve('config/linux/after-install.sh')
const afterRemove = path.resolve('config/linux/after-remove.sh')

const config: ForgeConfig = {
    packagerConfig: {
        asar: true,
        // Migrations, agent prompts, typst templates, the license and notices are read from disk at runtime,
        // so keep them out of the asar. npm-notices.txt comes from the generateAssets hook below, and
        // vendor/ goes in through the packageAfterCopy hook.
        // The .png is the Linux window icon (see windowIcon() in src/main/app/paths.ts).
        extraResource: [
            './drizzle',
            './prompts',
            './typst-templates',
            './LICENSE',
            './THIRD_PARTY_NOTICES.txt',
            './.generated/npm-notices.txt',
            `${appIcon}.png`,
        ],
        // No extension: packager adds .icns (and the .icon beside it) or .ico.
        icon: appIcon,
        ...(osxNotarize ? { osxSign: safariSigning, osxNotarize } : {}),
        ...(windowsSign ? { windowsSign } : {}),
        // A universal build has both arches' prebuilt native packages in each slice (the release workflow
        // installs the x64 ones), identical on both sides, so they are kept as they are instead of merged.
        osxUniversal: { x64ArchFiles: '**/node_modules/{@libsql,@napi-rs}/*darwin*/*.node' },
        // The Vite plugin otherwise ignores everything but `/.vite`, which drops
        // node_modules entirely. vite.main.config.mts externalizes the runtime deps
        // (@libsql/client has native bindings and cannot be bundled), so they have to
        // exist on disk or the main process throws MODULE_NOT_FOUND before it opens a
        // window. Packager prunes devDependencies from what we keep here, but not the caches tools
        // leave in node_modules/.vitest-cache and .vite, which were 300 MB of a local build's asar.
        ignore: (file: string) => {
            if (!file) return false
            if (file.startsWith('/node_modules/.')) return true
            // Only Sentry gets our source maps (docs/telemetry.md)
            if (file.startsWith('/.vite/') && file.endsWith('.map')) return true
            return !(
                file.startsWith('/.vite') ||
                file.startsWith('/node_modules') ||
                file === '/package.json'
            )
        },
    },
    rebuildConfig: {},
    hooks: {
        generateAssets: async () => writeNpmNotices(),
        preStart: async () => patchDevAppIcon(),
        // Only the target's pandoc and typst ship, from vendor/<platform>-<arch>/ (see
        // scripts/fetch-tools.ts) to resources/vendor/, and the `two-weeks` CLI built around that
        // folder's Node to resources/cli/. All before signing. buildPath is resources/app.
        // Copies just the two binaries, so the versions.json stamp and strays stay behind.
        packageAfterCopy: async (_config, buildPath, _electronVersion, platform, arch) => {
            const resources = path.join(buildPath, '..')
            const target = `${platform}-${arch}`
            const binaries = ['pandoc', 'typst'].map((tool) =>
                platform === 'win32' ? `${tool}.exe` : tool,
            )
            const missing = binaries.filter(
                (exe) => !existsSync(path.resolve('vendor', target, exe)),
            )
            if (missing.length) {
                throw new Error(
                    `vendor/${target} has no ${missing.join(' or ')}. Run: npm run tools:fetch -- --platform ${platform} --arch ${arch}`,
                )
            }
            const to = path.join(resources, 'vendor')
            mkdirSync(to, { recursive: true })
            for (const exe of binaries)
                cpSync(path.resolve('vendor', target, exe), path.join(to, exe))
            // A folder of its own: beside the app's binary the names would clash
            const outDir = path.join(resources, 'cli')
            await buildCli({ root: process.cwd(), platform, arch, version, outDir })
            cpSync(
                path.resolve('vendor', target, 'node-LICENSE.txt'),
                path.join(resources, 'node-notices.txt'),
            )
            if (platform === 'darwin') {
                const root = process.cwd()
                buildSettingsAddon(root, path.join(resources, 'safari', 'settings.node'), arch)
                const appex = path.join(resources, '..', 'PlugIns', 'two weeks.appex')
                buildSafariExtension({ root, appex, id: SAFARI_EXTENSION_ID, version, arch })
                // A release's osxSign signs it with the app
                if (!osxNotarize) signLocally(appex)
            }
            cpSync(path.resolve('assets/easter-egg.png'), path.join(resources, 'easter-egg.png'))
        },
    },
    makers: [
        new MakerSquirrel({
            version: squirrelVersion(version),
            setupIcon: `${appIcon}.ico`,
            // From `npm run generate-icons`
            loadingGif: './assets/squirrel/install.gif',
            ...(windowsSign ? { windowsSign } : {}),
        }),
        new MakerZIP({}, ['darwin']),
        new MakerDMG({
            icon: `${appIcon}.icns`,
            // From `npm run generate-icons`; the arrow on it lines up with these positions.
            background: './assets/dmg/background.png',
            iconSize: DMG_ICON_SIZE,
            contents: (opts) => [
                { x: DMG_ICONS.appX, y: DMG_ICONS.y, type: 'file', path: opts.appPath },
                { x: DMG_ICONS.applicationsX, y: DMG_ICONS.y, type: 'link', path: '/Applications' },
            ],
            additionalDMGOptions: { window: { size: DMG_WINDOW } },
        }),
        new MakerDeb({
            options: {
                icon: `${appIcon}.png`,
                ...linuxCommands,
                scripts: { postinst: afterInstall, postrm: afterRemove },
            },
        }),
        ...(canBuildRpm
            ? [
                  new MakerRpm({
                      // All but the icon reach electron-installer-redhat, but the maker's types leave some out
                      options: {
                          icon: `${appIcon}.png`,
                          ...linuxCommands,
                          scripts: { post: afterInstall, postun: afterRemove },
                          specTemplate: rpmSpecTemplate(),
                      } as MakerRpmConfig['options'],
                  }),
              ]
            : []),
    ],
    plugins: [
        // Unpacks @libsql/* native bindings from the asar.
        new AutoUnpackNativesPlugin({}),
        new VitePlugin({
            build: [
                {
                    entry: 'src/main.ts',
                    config: 'config/vite.main.config.mts',
                    target: 'main',
                },
                {
                    entry: 'src/preload.ts',
                    config: 'config/vite.preload.config.mts',
                    target: 'preload',
                },
            ],
            renderer: [
                {
                    name: 'main_window',
                    config: 'config/vite.renderer.config.mts',
                },
            ],
        }),
        // Locks down Electron features at package time, before code signing
        new FusesPlugin({
            version: FuseVersion.V1,
            [FuseV1Options.RunAsNode]: false,
            [FuseV1Options.EnableCookieEncryption]: true,
            [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
            [FuseV1Options.EnableNodeCliInspectArguments]: false,
            [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
            [FuseV1Options.OnlyLoadAppFromAsar]: true,
        }),
    ],
}

export default config
