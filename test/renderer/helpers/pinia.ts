// A fresh active pinia (and empty localStorage) before every test, so store
// state never leaks between them. Call once at the top of a test file:
//
//     usePiniaPerTest()
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach } from 'vitest'
import { useUserStore } from '../../../src/store/user'
import { buildUser } from './models'

export function usePiniaPerTest() {
    beforeEach(() => {
        setActivePinia(createPinia())
        localStorage.clear()
        // Loaded, as App.vue's initStore() leaves it before any page mounts.
        useUserStore().user = buildUser()
    })
}
