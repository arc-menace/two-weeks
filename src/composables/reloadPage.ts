// Its own module so a test can stand in for it: jsdom's location can't be replaced.
export const reloadPage = () => window.location.reload()
