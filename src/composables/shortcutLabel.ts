// A button's tooltip with the shortcut that does the same.
import { t } from '../i18n'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import { formatBinding } from './shortcuts'

/** "Bold (Ctrl+B)", or just the label when the action is unbound. */
export function useShortcutLabel() {
    const deviceStore = useDeviceSettingsStore()
    return (label: string, actionId: string) => {
        const binding = deviceStore.shortcutBindings[actionId]
        return binding
            ? t('resume.documentHeader.withShortcut', { label, shortcut: formatBinding(binding) })
            : label
    }
}
