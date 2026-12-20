/**
 * Feature switches.
 *
 * AUTO_DETECT: find body, pallu, border and blouse from one photo of the whole saree.
 * On hold until detection is reliable; the code (api/app/saree.py `analyse`, POST /api/sarees,
 * Dropzone and SareeParts) stays in place. Set to true to show the mode switch in the studio.
 */
export const AUTO_DETECT = false;
