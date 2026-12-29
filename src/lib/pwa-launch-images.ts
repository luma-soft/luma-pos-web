/**
 * Launch images for the Home Screen web app on iPhone. Without one, iOS shows
 * a black screen until the first page paints. iOS picks the image whose media
 * query matches the device exactly, so every screen size needs its own file:
 * public/launch/<width>x<height>@<scale>x.png, with the iOS app's launch
 * artwork (168pt wide, centred) on its #EAF5FF background.
 */
const IPHONE_SCREENS = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [414, 736, 3],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
] as const;

export const PWA_LAUNCH_IMAGES = IPHONE_SCREENS.map(([width, height, scale]) => ({
  url: `/launch/${width}x${height}@${scale}x.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
}));
