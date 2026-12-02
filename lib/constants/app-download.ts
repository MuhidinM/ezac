/**
 * The citizen app is an Android APK shared from Google Drive until store
 * listings are live. Label every link to it as an Android download (APK),
 * never as "App Store" or "Google Play". When real store listings exist, add
 * their URLs here and show store buttons only for those.
 */
export const CITIZEN_APP_DOWNLOAD_URL =
  "https://drive.google.com/file/d/1nZ5cgKIjEPsZxR1nAqSOGdZkwwS8QfXS/view?usp=sharing";

/** Screenshots of the citizen app shown in the home page download section. */
export const CITIZEN_APP_SCREENS = {
  home: "/images/app/screen-home.webp",
  splash: "/images/app/screen-splash.webp",
} as const;
