<template>
    <section class="flex flex-col gap-4">
        <div>
            <h2 class="text-lg font-semibold">{{ $t('dev.colorSwatches.heading') }}</h2>
            <p class="text-ink-soft mt-0.5 text-sm">{{ $t('dev.colorSwatches.intro') }}</p>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
            <div
                v-for="panel in panels"
                :key="panel.theme"
                class="flex flex-col gap-4 rounded-md border p-3"
                :style="panel.style"
            >
                <h3 class="font-semibold">{{ $t(THEME_LABELS[panel.theme]) }}</h3>
                <div class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
                    <div
                        v-for="token in panel.tokens"
                        :key="token.name"
                        class="flex items-center gap-2"
                    >
                        <span
                            class="size-8 shrink-0 rounded border"
                            :style="{ backgroundColor: token.hex, borderColor: panel.edge }"
                        />
                        <div class="flex min-w-0 flex-col text-xs">
                            <span class="font-medium break-all">{{ token.name }}</span>
                            <span :style="{ color: panel.soft }">{{ token.hex }}</span>
                        </div>
                    </div>
                </div>
                <div class="flex flex-col gap-2">
                    <h4 class="text-sm font-semibold">
                        {{ $t('dev.colorSwatches.statusPalette') }}
                    </h4>
                    <div class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
                        <div
                            v-for="color in STATUS_PALETTE"
                            :key="color.hex"
                            class="flex items-center gap-2"
                        >
                            <span
                                class="size-8 shrink-0 rounded-full"
                                :style="{ backgroundColor: statusShade(color.hex) }"
                            />
                            <div class="flex min-w-0 flex-col text-xs">
                                <span class="font-medium">{{ color.name }}</span>
                                <span :style="{ color: panel.soft }">{{ color.hex }}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// Every theme token and status palette color, both themes at once whatever the app's theme is.
// Each panel paints itself from THEME_COLORS rather than the live custom properties, which only
// hold the current theme's values.
import type { CSSProperties } from 'vue'
import type { MessageKey } from '../../i18n'
import { STATUS_PALETTE } from '../../shared/applicationStatus'
import { THEME_COLORS, type Theme, type ThemeColor } from '../../shared/themeColors'
import { statusShade } from '../../composables/statusColor'

const THEME_LABELS: Record<Theme, MessageKey> = {
    light: 'dev.colorSwatches.light',
    dark: 'dev.colorSwatches.dark',
}

// index.css's --status-* bounds for each theme, so statusShade lifts the palette as that theme does.
const STATUS_LIFT: Record<Theme, number> = { light: 0, dark: 0.8 }

const panels = (['light', 'dark'] as const).map((theme) => {
    const colors = THEME_COLORS[theme]
    const style: CSSProperties & Record<`--${string}`, string | number> = {
        backgroundColor: colors.page,
        color: colors.ink,
        borderColor: colors.line,
        '--status-lift': STATUS_LIFT[theme],
    }
    return {
        theme,
        style,
        soft: colors['ink-soft'],
        edge: colors['line-strong'],
        tokens: (Object.keys(colors) as ThemeColor[]).map((name) => ({
            name,
            hex: colors[name],
        })),
    }
})
</script>
