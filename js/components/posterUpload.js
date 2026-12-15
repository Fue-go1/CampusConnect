/**
 * posterUpload.js
 * Prepares a picture chosen by a club executive for use as an event poster.
 *
 * - The picture is drawn at 800 x 1030, the size of the designed posters, so
 *   cards, thumbnails and the event page need no special layout for it.
 * - A picture with nearly the same shape fills the frame. Any other shape is
 *   shown whole on a soft copy of itself, because cropping a flyer could cut
 *   off its date or venue.
 * - It is saved as WebP (JPEG where the browser cannot write WebP) and made
 *   small enough for a Firestore document. Redrawing it also removes the
 *   photo's hidden data, such as the GPS position where it was taken.
 */
export const POSTER_W = 800;
export const POSTER_H = 1030;
export const POSTER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_MB = 20;
const MAX_BYTES = 400 * 1024; // firestore.rules allows up to 500,000 bytes
const CROP_LIMIT = 0.05;      // crop only if at most 5% of the picture is lost

/** Works out how a picture of w x h fits the poster frame. */
export function fitPoster(w, h) {
  const cover = Math.max(POSTER_W / w, POSTER_H / h);
  const contain = Math.min(POSTER_W / w, POSTER_H / h);
  const crop = 1 - contain / cover <= CROP_LIMIT;
  const at = (k) => ({ x: (POSTER_W - w * k) / 2, y: (POSTER_H - h * k) / 2, w: w * k, h: h * k });
  return { crop, cover: at(cover), picture: at(crop ? cover : contain) };
}

/** Checks the file before it is opened. Returns a message, or '' if it is fine. */
export function posterFileError(file) {
  if (file.type === 'image/gif' || file.type.startsWith('video/')) {
    return 'Choose a still picture (JPG, PNG or WebP). To make it move, pick an animation below after adding it.';
  }
  if (!POSTER_TYPES.includes(file.type)) return 'This file type does not work here. Choose a JPG, PNG or WebP picture.';
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `This picture is larger than ${MAX_FILE_MB} MB. Choose a smaller one.`;
  return '';
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => { canvas.toBlob(resolve, type, quality); });

/** Turns a chosen file into a poster Blob. Throws an Error with a message for the user. */
export async function preparePoster(file) {
  const problem = posterFileError(file);
  if (problem) throw new Error(problem);

  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new Error('This picture could not be opened. Try another one.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; // behind transparent PNGs
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const fit = fitPoster(picture.width, picture.height);
  const draw = (r) => ctx.drawImage(picture, r.x, r.y, r.w, r.h);
  if (!fit.crop) {
    // Soft background: shrink in steps to a few pixels, then enlarge in steps.
    // Small steps keep it smooth, and this works in browsers without canvas filters.
    draw(fit.cover);
    let from = canvas;
    for (const w of [400, 200, 100, 50, 25, 12, 6, 12, 25, 50, 100, 200, 400]) {
      const step = document.createElement('canvas');
      step.width = w;
      step.height = Math.round((w * POSTER_H) / POSTER_W);
      const c = step.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(from, 0, 0, step.width, step.height);
      from = step;
    }
    ctx.drawImage(from, 0, 0, POSTER_W, POSTER_H);
    ctx.fillStyle = 'rgb(20 16 26 / 0.35)';
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  }
  draw(fit.picture);
  picture.close?.();

  for (const quality of [0.86, 0.75, 0.62, 0.5, 0.35]) {
    let blob = await toBlob(canvas, 'image/webp', quality);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('This picture is too detailed to save. Try another one.');
}

/** Blob to data: URL, used to keep the picture in localStorage in local mode. */
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
