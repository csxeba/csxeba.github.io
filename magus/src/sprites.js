const TILE = 16;

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error(`Nem tölthető be: ${source}`)));
    image.src = source;
  });
}

export async function loadSheets() {
  const [chars, tiles] = await Promise.all([
    loadImage("assets/chars.png"),
    loadImage("assets/tiles.png"),
  ]);
  return { chars, tiles };
}

export function drawSprite(ctx, sheet, col, row, x, y, scale) {
  ctx.drawImage(
    sheet,
    col * TILE,
    row * TILE,
    TILE,
    TILE,
    x,
    y,
    TILE * scale,
    TILE * scale,
  );
}
