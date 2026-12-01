// Rebuild the public social card using only Meetha typography and brand colors.
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = p => fileURLToPath(new URL(p, import.meta.url));
GlobalFonts.registerFromPath(path("../server/fonts/CormorantGaramond-Regular.ttf"), "Meetha Serif");
GlobalFonts.registerFromPath(path("../server/fonts/LiberationSans-Regular.ttf"), "Meetha Sans");
const card = createCanvas(1200, 630);
const ctx = card.getContext("2d");
const backdrop = ctx.createLinearGradient(0, 0, 1200, 630);
backdrop.addColorStop(0, "#321D15");
backdrop.addColorStop(1, "#170D0A");
ctx.fillStyle = backdrop;
ctx.fillRect(0, 0, 1200, 630);
ctx.strokeStyle = "#A78262";
ctx.lineWidth = 1.5;
ctx.strokeRect(35, 35, 1130, 560);
ctx.textAlign = "center";
ctx.fillStyle = "#F7F0E5";
ctx.font = '132px "Meetha Serif"';
ctx.fillText("Meetha", 600, 320);
ctx.fillStyle = "#D2AE8A";
ctx.fillRect(550, 355, 100, 1);
ctx.font = '25px "Meetha Sans"';
ctx.fillText("See yourself the way a stylist would.", 600, 411);
writeFileSync(path("../client/public/meetha-social-preview.png"), card.toBuffer("image/png"));
