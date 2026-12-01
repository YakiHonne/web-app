export const MAX_EMOJI_SIZE = 2 * 1024 * 1024;
const MAX_SIDE = 512;
const TARGET_SIDE = 256;

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    image.src = url;
  });

/**
 * Makes large photos small: an emoji is drawn at 32px and loaded in every feed.
 * Other formats can be animated, they stay as they are.
 */
export const prepareEmojiImage = async (file) => {
  if (!["image/png", "image/jpeg"].includes(file.type)) return file;
  try {
    const image = await loadImage(file);
    const side = Math.max(image.naturalWidth, image.naturalHeight);
    if (side <= MAX_SIDE) return file;
    const scale = TARGET_SIDE / side;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas
      .getContext("2d")
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return file;
    const name = `${file.name.replace(/\.[^.]+$/, "")}.png`;
    return new File([blob], name, { type: "image/png" });
  } catch (err) {
    console.log(err);
    return file;
  }
};
