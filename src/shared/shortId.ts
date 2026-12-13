// Ids as the CLI prints them, git-style; main uses it too for messages the CLI shows.
export const SHORT_ID_LENGTH = 8

export const shortId = (id: string) => id.slice(0, SHORT_ID_LENGTH)
