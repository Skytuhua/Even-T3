import { name, version } from '../app.json'

/** What the phone and the glasses call the app. It is set in app.json only. */
export const APP_NAME = name
/** To name in a report. */
export const APP_VERSION = version

/** Its name in the list of apps that each computer lets in, where T3's own apps are listed too. */
export const CLIENT_NAME = `${APP_NAME} for glasses`
