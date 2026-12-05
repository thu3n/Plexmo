import { SHARE_FONT_FAMILY, SHARE_IMAGE, fitText, type DrawOp } from "./share-image-layout";

/**
 * Paints share-image draw ops onto a Canvas 2D and returns a PNG blob.
 * Browser-only. Posters are same-origin (/api/image or /api/share/image), so
 * the canvas stays untainted and toBlob works; a poster that fails to load is
 * drawn as its placeholder instead of failing the whole image.
 */

export type ImageLoader = (src: string) => Promise<HTMLImageElement | null>;

export const loadImage: ImageLoader = (src) =>
    new Promise((resolve) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });

const roundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    // roundRect is Safari 16+; square corners beat no image on older devices.
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
};

/** object-fit: cover — crop the source to the target's aspect ratio. */
const drawCover = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) => {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
};

const paint = (ctx: CanvasRenderingContext2D, op: DrawOp, images: Map<string, HTMLImageElement | null>) => {
    switch (op.kind) {
        case "fill":
            ctx.fillStyle = op.color;
            ctx.fillRect(0, 0, SHARE_IMAGE.width, SHARE_IMAGE.height);
            return;
        case "glow": {
            const gradient = ctx.createRadialGradient(op.x, op.y, 0, op.x, op.y, op.radius);
            gradient.addColorStop(0, op.color);
            gradient.addColorStop(1, "transparent");
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, SHARE_IMAGE.width, SHARE_IMAGE.height);
            return;
        }
        case "panel":
            ctx.fillStyle = op.color;
            roundedRect(ctx, op.x, op.y, op.w, op.h, op.radius);
            ctx.fill();
            return;
        case "poster": {
            const img = op.src ? images.get(op.src) : null;
            ctx.save();
            roundedRect(ctx, op.x, op.y, op.w, op.h, op.radius);
            ctx.clip();
            if (img) drawCover(ctx, img, op.x, op.y, op.w, op.h);
            else {
                ctx.fillStyle = op.placeholder;
                ctx.fillRect(op.x, op.y, op.w, op.h);
            }
            ctx.restore();
            return;
        }
        case "text":
            ctx.font = `${op.weight} ${op.size}px ${SHARE_FONT_FAMILY}`;
            ctx.fillStyle = op.color;
            ctx.textAlign = op.align;
            ctx.textBaseline = "alphabetic";
            ctx.fillText(fitText(op.text, op.maxWidth, (s) => ctx.measureText(s).width), op.x, op.y);
            return;
    }
};

export async function renderShareImage(ops: DrawOp[], load: ImageLoader = loadImage): Promise<Blob> {
    const sources = [...new Set(ops.flatMap((op) => (op.kind === "poster" && op.src ? [op.src] : [])))];
    const loaded = await Promise.all(sources.map(async (src) => [src, await load(src)] as const));
    const images = new Map(loaded);

    const canvas = document.createElement("canvas");
    canvas.width = SHARE_IMAGE.width;
    canvas.height = SHARE_IMAGE.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available in this browser");
    for (const op of ops) paint(ctx, op, images);

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image"))), "image/png");
    });
}
