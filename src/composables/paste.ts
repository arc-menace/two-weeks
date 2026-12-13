// By `input` the pasted text is in the field (and v-model); `paste` fires too early.
export function onPasted(handler: () => void): (event: Event) => void {
    return (event) => {
        if ((event as InputEvent).inputType === 'insertFromPaste') handler()
    }
}
