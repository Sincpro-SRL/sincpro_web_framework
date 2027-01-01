/**
 * The browser as the client's device (`@sincpro/client-framework`): what its `Connectivity`, its
 * `Preferences` and a use case that tells a person something or gives them a file are given on the web.
 */
export { browserDownloads } from "@sincpro/web-framework/device/downloads";
export { browserNetwork } from "@sincpro/web-framework/device/network";
export {
  type ToastNotifier,
  toastNotifier,
  UserNotices,
} from "@sincpro/web-framework/device/notices";
export { browserPreferences } from "@sincpro/web-framework/device/preferences";
