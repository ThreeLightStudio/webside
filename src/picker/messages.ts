/** Repeated as a literal inside runPicker, which cannot import. */
export const PICKER_KEY_MESSAGE = 'webside:picker-key'
/** From the service worker: the picker shortcut was pressed in this window. */
export const START_PICKER_MESSAGE = 'webside:start-picker'
/** Session key the worker leaves when the shortcut also had to open the panel. */
export const PENDING_PICKER_KEY = 'webside:pending-picker'
/** From the service worker: the full-page capture shortcut was pressed in this window. */
export const START_FULLPAGE_MESSAGE = 'webside:start-fullpage'
/** Session key the worker leaves when the full-page shortcut had to open the panel. */
export const PENDING_FULLPAGE_KEY = 'webside:pending-fullpage'
export const PENDING_PICKER_MAX_AGE_MS = 3000
/** Session key holding the unsaved pick the viewer tab shows (its images use previewImageId). */
export const PREVIEW_PICK_KEY = 'webside:preview-pick'
