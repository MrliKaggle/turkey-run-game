// Every pixel the player sees: the farmyard, barn and kitchen scenery, the
// turkey, the farmer, the obstacles, the HUD, and the title and end screens.
// All art is drawn with canvas paths — the game ships no image files.
// Every decoration is a deterministic function of (scroll, time, index):
// no Math.random anywhere, so the screenshot scenes are repeatable.

import { ESCAPE_DISTANCE, FEATHERS, FIELD, FONT, KNIFE, PALETTE, STAGES } from './config.js';
import { FARMER_STATE } from './farmer.js';
import { haystackHideoutReady } from './hiding.js';
import { decoyReady } from './decoy.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const LEAF_COLORS = ['#e86a1c', '#f2a541', '#c94f2e', '#d9a41e', '#b5773a'];
const CONFETTI_COLORS = ['#ffd94a', '#8be28b', '#ff9d2e', '#ff5a3c', '#fff8ec'];

/** How far dusk has fallen over the last stretch: 0 before 700 m, full
 * at 800 m. Pure distance, so the late kitchen always looks the same. */
export function duskFactor(distance) {
  return Math.max(0, Math.min(1, (distance - 700) / 100));
}

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function outlineText(ctx, str, x, y, size, color, align = 'left') {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = 'rgba(60, 25, 5, 0.85)';
  ctx.lineJoin = 'round';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** A soft button; returns its rect so the game can click it. */
export function drawButton(ctx, ui, id, x, y, w, h, label, sub = '') {
  ctx.fillStyle = 'rgba(60, 25, 5, 0.55)';
  roundRect(ctx, x + 4, y + 5, w, h, 14);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#ffb347');
  grad.addColorStop(1, '#e86a1c');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff3d6';
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 12);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (sub ? -2 : 11), sub ? 26 : 34, '#fff8ec', 'center', '900');
  if (sub) text(ctx, sub, x + w / 2, y + h - 12, 15, '#ffe9b8', 'center');
  ui.buttons[id] = { x, y, width: w, height: h };
  return ui.buttons[id];
}

/** A soft ground shadow: shrinks and fades as the owner rises. */
function groundShadow(ctx, cx, groundY, width, heightAbove) {
  const k = Math.max(0.35, Math.min(1, 1 - heightAbove / 320));
  ctx.fillStyle = `rgba(30, 15, 5, ${0.28 * k})`;
  ellipse(ctx, cx, groundY + 4, width * k, 7 * k);
}

function drawCloud(ctx, x, y, scale, alpha = 0.9) {
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ellipse(ctx, x, y, 42 * scale, 20 * scale);
  ellipse(ctx, x - 30 * scale, y + 6 * scale, 28 * scale, 15 * scale);
  ellipse(ctx, x + 32 * scale, y + 6 * scale, 30 * scale, 16 * scale);
  // Soft grey underside so clouds read as volume, not blobs.
  ctx.fillStyle = `rgba(220, 200, 180, ${alpha * 0.5})`;
  ellipse(ctx, x, y + 10 * scale, 40 * scale, 10 * scale);
}

function drawBird(ctx, x, y, flap) {
  ctx.strokeStyle = 'rgba(70, 45, 25, 0.75)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const w = 8 + flap * 4;
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.quadraticCurveTo(x - 5, y - w, x, y);
  ctx.quadraticCurveTo(x + 5, y - w, x + 12, y);
  ctx.stroke();
}

function drawLeaf(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.8;
  ellipse(ctx, 0, 0, size, size * 0.55);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawTree(ctx, x, groundY, scale, autumn) {
  // Tapered trunk with a bark highlight.
  ctx.fillStyle = '#5d3a1e';
  ctx.beginPath();
  ctx.moveTo(x - 7 * scale, groundY);
  ctx.lineTo(x - 4 * scale, groundY - 74 * scale);
  ctx.lineTo(x + 4 * scale, groundY - 74 * scale);
  ctx.lineTo(x + 7 * scale, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 220, 170, 0.25)';
  ctx.fillRect(x - 4 * scale, groundY - 70 * scale, 2.5 * scale, 66 * scale);
  // Canopy: layered circles with a dark underside and a lit crown.
  const colors = autumn ? ['#d95f1e', '#e86a1c', '#f2a541'] : ['#4e7a32', '#5d8a3c', '#6fa348'];
  const blobs = [
    { dx: -26, dy: -86, r: 30, c: 0 },
    { dx: 26, dy: -86, r: 30, c: 0 },
    { dx: 0, dy: -104, r: 36, c: 2 },
    { dx: -12, dy: -78, r: 28, c: 1 },
    { dx: 14, dy: -76, r: 26, c: 1 },
  ];
  for (const b of blobs) {
    ctx.fillStyle = colors[b.c];
    ellipse(ctx, x + b.dx * scale, groundY + b.dy * scale, b.r * scale, b.r * 0.82 * scale);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ellipse(ctx, x, groundY - 72 * scale, 40 * scale, 12 * scale);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.35)';
  ellipse(ctx, x - 10 * scale, groundY - 112 * scale, 18 * scale, 10 * scale);
}

function drawBush(ctx, x, groundY, scale, autumn) {
  ctx.fillStyle = autumn ? '#c96a2e' : '#5d8a3c';
  ellipse(ctx, x, groundY - 16 * scale, 34 * scale, 20 * scale);
  ctx.fillStyle = autumn ? '#e86a1c' : '#6fa348';
  ellipse(ctx, x - 12 * scale, groundY - 22 * scale, 20 * scale, 14 * scale);
  ellipse(ctx, x + 14 * scale, groundY - 20 * scale, 18 * scale, 12 * scale);
}

function drawHaystack(ctx, x, groundY, scale) {
  ctx.fillStyle = '#d9a41e';
  ctx.beginPath();
  ctx.ellipse(x, groundY, 70 * scale, 58 * scale, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.ellipse(x, groundY - 6 * scale, 58 * scale, 46 * scale, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 100, 20, 0.55)';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 22 * scale, groundY - 52 * scale);
    ctx.quadraticCurveTo(x + i * 30 * scale, groundY - 26 * scale, x + i * 24 * scale, groundY - 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 8 * scale, groundY - 56 * scale);
  ctx.lineTo(x + 6 * scale, groundY - 74 * scale);
  ctx.moveTo(x + 8 * scale, groundY - 56 * scale);
  ctx.lineTo(x - 4 * scale, groundY - 72 * scale);
  ctx.stroke();
}

function drawBarn(ctx, x, groundY, scale) {
  // Red barn with plank lines, white trim, gambrel roof and X-braced doors.
  ctx.fillStyle = 'rgba(30, 15, 5, 0.25)';
  ellipse(ctx, x + 85 * scale, groundY + 4, 100 * scale, 8);
  ctx.fillStyle = '#a33327';
  ctx.fillRect(x, groundY - 130 * scale, 170 * scale, 130 * scale);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + (170 / 6) * i * scale, groundY - 128 * scale);
    ctx.lineTo(x + (170 / 6) * i * scale, groundY);
    ctx.stroke();
  }
  // Gambrel roof: two slopes.
  ctx.fillStyle = '#7c241b';
  ctx.beginPath();
  ctx.moveTo(x - 12 * scale, groundY - 128 * scale);
  ctx.lineTo(x + 40 * scale, groundY - 168 * scale);
  ctx.lineTo(x + 85 * scale, groundY - 186 * scale);
  ctx.lineTo(x + 130 * scale, groundY - 168 * scale);
  ctx.lineTo(x + 182 * scale, groundY - 128 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x - 12 * scale, groundY - 128 * scale);
  ctx.lineTo(x + 40 * scale, groundY - 168 * scale);
  ctx.lineTo(x + 85 * scale, groundY - 186 * scale);
  ctx.lineTo(x + 85 * scale, groundY - 172 * scale);
  ctx.lineTo(x + 44 * scale, groundY - 156 * scale);
  ctx.lineTo(x - 4 * scale, groundY - 124 * scale);
  ctx.closePath();
  ctx.fill();
  // Loft door with X brace.
  ctx.fillStyle = '#5d2b1a';
  ctx.fillRect(x + 62 * scale, groundY - 122 * scale, 46 * scale, 44 * scale);
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 3 * scale;
  ctx.strokeRect(x + 62 * scale, groundY - 122 * scale, 46 * scale, 44 * scale);
  ctx.beginPath();
  ctx.moveTo(x + 62 * scale, groundY - 122 * scale);
  ctx.lineTo(x + 108 * scale, groundY - 78 * scale);
  ctx.moveTo(x + 108 * scale, groundY - 122 * scale);
  ctx.lineTo(x + 62 * scale, groundY - 78 * scale);
  ctx.stroke();
  // Big door with X brace.
  ctx.fillStyle = '#5d2b1a';
  ctx.fillRect(x + 55 * scale, groundY - 76 * scale, 60 * scale, 76 * scale);
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 4 * scale;
  ctx.strokeRect(x + 55 * scale, groundY - 76 * scale, 60 * scale, 76 * scale);
  ctx.beginPath();
  ctx.moveTo(x + 55 * scale, groundY - 76 * scale);
  ctx.lineTo(x + 115 * scale, groundY);
  ctx.moveTo(x + 115 * scale, groundY - 76 * scale);
  ctx.lineTo(x + 55 * scale, groundY);
  ctx.stroke();
}

function drawGrassTuft(ctx, x, groundY, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x - 5, groundY - 12);
  ctx.moveTo(x + 3, groundY);
  ctx.lineTo(x + 3, groundY - 15);
  ctx.moveTo(x + 6, groundY);
  ctx.lineTo(x + 11, groundY - 10);
  ctx.stroke();
}

function drawBackground(ctx, world, time) {
  const stage = world.stage;
  const scroll = world.distance * 50;
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, stage.skyTop);
  grad.addColorStop(0.55, stage.skyMid || stage.skyBottom);
  grad.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  if (stage.id === 'kitchen') {
    drawKitchenWall(ctx, world, time);
  } else {
    // Sun with a warm halo.
    const glow = ctx.createRadialGradient(1060, 110, 10, 1060, 110, 150);
    glow.addColorStop(0, 'rgba(255, 220, 140, 0.75)');
    glow.addColorStop(0.45, 'rgba(255, 200, 110, 0.25)');
    glow.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(880, -40, 360, 300);
    ctx.fillStyle = stage.sun;
    ellipse(ctx, 1060, 110, 46, 46);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ellipse(ctx, 1046, 96, 16, 12);
    // Drifting clouds.
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 360 - scroll * 0.15 + time * 6) % 1500 + 1500) % 1500 - 110;
      drawCloud(ctx, cx, 70 + i * 42, 0.8 + (i % 2) * 0.35, 0.95);
    }
    // Birds, far off.
    for (let i = 0; i < 3; i += 1) {
      const bx = ((i * 520 - scroll * 0.25 + time * 22) % 1500 + 1500) % 1500 - 110;
      drawBird(ctx, bx, 96 + i * 46, Math.sin(time * 6 + i * 2));
    }
    // Far hills, then nearer hills — two parallax layers.
    ctx.fillStyle = stage.hillFar || '#9dbb6a';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.lineTo(x, 496 + Math.sin((x + scroll * 0.15) / 200) * 26);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.lineTo(0, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stage.hillNear || '#7fae62';
    ctx.beginPath();
    ctx.moveTo(0, 540);
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.lineTo(x, 528 + Math.sin((x + scroll * 0.3) / 160) * 20);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.lineTo(0, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // Trees, bushes, barns and haystacks drifting past at mid parallax.
    for (let i = 0; i < 5; i += 1) {
      const tx = ((i * 430 - scroll * 0.4 + 2000) % 1600 + 1600) % 1600 - 160;
      drawTree(ctx, tx, FIELD.groundY, 0.9 + (i % 3) * 0.25, stage.id !== 'woods');
    }
    for (let i = 0; i < 4; i += 1) {
      const bx = ((i * 520 - scroll * 0.55 + 700) % 1700 + 1700) % 1700 - 200;
      drawBush(ctx, bx, FIELD.groundY, 0.9 + (i % 2) * 0.3, stage.id !== 'woods');
    }
    if (stage.id === 'woods') {
      // Denser woodland: a second row of tall pines and shafts of light.
      for (let i = 0; i < 7; i += 1) {
        const tx = ((i * 260 - scroll * 0.5 + 1400) % 1500 + 1500) % 1500 - 110;
        drawTree(ctx, tx, FIELD.groundY, 1.15, false);
      }
      ctx.fillStyle = 'rgba(255, 244, 180, 0.07)';
      for (let i = 0; i < 3; i += 1) {
        const lx = 260 + i * 380 + Math.sin(time * 0.4 + i) * 20;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx + 90, 0);
        ctx.lineTo(lx + 30, FIELD.groundY);
        ctx.lineTo(lx - 60, FIELD.groundY);
        ctx.closePath();
        ctx.fill();
      }
      // Fireflies, blinking in the shade.
      for (let i = 0; i < 12; i += 1) {
        const fx = ((i * 173 - scroll * 0.3 + 400) % 1400 + 1400) % 1400 - 60;
        const fy = 300 + Math.sin(time * 0.7 + i * 1.7) * 42 + (i % 5) * 34;
        const blink = 0.35 + 0.55 * Math.max(0, Math.sin(time * 2 + i * 2.3));
        ctx.fillStyle = `rgba(255, 244, 150, ${blink * 0.25})`;
        ellipse(ctx, fx, fy, 10, 10);
        ctx.fillStyle = `rgba(255, 244, 150, ${blink})`;
        ellipse(ctx, fx, fy, 3, 3);
      }
    } else {
      const bx = ((900 - scroll * 0.55 + 3000) % 2600 + 2600) % 2600 - 300;
      drawBarn(ctx, bx, FIELD.groundY, 1);
      const hx = ((1500 - scroll * 0.5 + 1800) % 2400 + 2400) % 2400 - 260;
      drawHaystack(ctx, hx, FIELD.groundY, 0.9);
    }
    // Falling autumn leaves.
    for (let i = 0; i < 8; i += 1) {
      const lx = ((i * 211 - scroll * 0.6 + time * 24 * (1 + (i % 3))) % 1400 + 1400) % 1400 - 60;
      const ly = ((i * 97 + time * 30 * (1 + (i % 2))) % 520) + 40;
      drawLeaf(ctx, lx, ly, time * 1.2 + i, 6 + (i % 3) * 2, LEAF_COLORS[i % LEAF_COLORS.length]);
    }
    // Fence posts rattling past along the ground. The rails sit at ankle
    // height, so they never cross the turkey's body: the bird reads as
    // running in front of the fence, not half-hidden behind it.
    ctx.fillStyle = '#7a4a24';
    for (let x = -((scroll * 1) % 140); x < FIELD.width; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, FIELD.groundY - 42);
      ctx.lineTo(x + 4, FIELD.groundY - 50);
      ctx.lineTo(x + 8, FIELD.groundY - 42);
      ctx.lineTo(x + 8, FIELD.groundY);
      ctx.lineTo(x, FIELD.groundY);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(x + 26, FIELD.groundY - 34, 8, 34);
    }
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(0, FIELD.groundY - 22, FIELD.width, 7);
    ctx.fillRect(0, FIELD.groundY - 10, FIELD.width, 7);
    ctx.fillStyle = 'rgba(255, 220, 170, 0.25)';
    ctx.fillRect(0, FIELD.groundY - 22, FIELD.width, 2);
  }

  // Ground.
  if (stage.id === 'kitchen') {
    // Checkered kitchen floor.
    const groundGrad = ctx.createLinearGradient(0, FIELD.groundY, 0, FIELD.height);
    groundGrad.addColorStop(0, stage.ground);
    groundGrad.addColorStop(1, stage.groundDark);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    for (let i = 0; i < 16; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 240, 210, 0.10)' : 'rgba(0, 0, 0, 0.10)';
      ctx.fillRect(i * 80, FIELD.groundY, 80, FIELD.height - FIELD.groundY);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(0, FIELD.groundY + 48, FIELD.width, 3);
  } else {
    const groundGrad = ctx.createLinearGradient(0, FIELD.groundY, 0, FIELD.height);
    groundGrad.addColorStop(0, stage.ground);
    groundGrad.addColorStop(1, stage.groundDark);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    // Grass lip where the dirt meets the field.
    ctx.fillStyle = stage.accent;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 2);
    // Dirt speckles, pebbles and grass tufts scrolling past.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let i = 0; i < 24; i += 1) {
      const px = ((i * 197 - scroll + 4000) % 1400 + 1400) % 1400 - 60;
      ellipse(ctx, px, FIELD.groundY + 30 + (i % 3) * 22, 26, 7);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (let i = 0; i < 10; i += 1) {
      const px = ((i * 311 - scroll * 1.2 + 900) % 1400 + 1400) % 1400 - 60;
      ellipse(ctx, px, FIELD.groundY + 44 + (i % 4) * 14, 5, 3.5);
    }
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 173 - scroll + 500) % 1400 + 1400) % 1400 - 60;
      drawGrassTuft(ctx, tx, FIELD.groundY + 2, stage.accent);
    }
  }

  // Vignette: darkens the corners so the playfield reads as a scene.
  const vig = ctx.createRadialGradient(640, 360, 320, 640, 360, 780);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(30, 15, 5, 0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawKitchenWall(ctx, world, time) {
  // Warm tiled wall, a window onto the night, hanging pans and the big oven.
  ctx.fillStyle = '#7a4a3a';
  ctx.fillRect(0, 0, FIELD.width, 470);
  ctx.fillStyle = 'rgba(255, 220, 180, 0.06)';
  for (let i = 0; i < 6; i += 1) {
    const tx = ((i * 340 - world.distance * 25 + 1200) % 1500 + 1500) % 1500 - 110;
    ctx.fillRect(tx, 0, 130, 470);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 470; y += 46) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(FIELD.width, y);
    ctx.stroke();
  }
  for (let x = 0; x < FIELD.width; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 470);
    ctx.stroke();
  }
  // Window with the moon — sinking into a warm dusk sun over the last
  // stretch, as evening falls on the run home.
  const dusk = duskFactor(world.distance);
  ctx.fillStyle = lerpColor('#2b1e3f', '#8a4a22', dusk);
  roundRect(ctx, 120, 70, 220, 170, 10);
  ctx.fill();
  ctx.fillStyle = lerpColor('#f5e6c8', '#ffb347', dusk);
  ellipse(ctx, 280, 130 + dusk * 55, 34, 34);
  ctx.fillStyle = `rgba(255, ${Math.floor(230 - 51 * dusk)}, ${Math.floor(200 - 129 * dusk)}, ${0.35 + 0.35 * dusk})`;
  ellipse(ctx, 280, 130 + dusk * 55, 48, 48);
  ctx.fillStyle = '#fff8ec';
  ellipse(ctx, 190, 200, 8, 8);
  ellipse(ctx, 250, 220, 5, 5);
  ellipse(ctx, 310, 100, 4, 4);
  ctx.strokeStyle = '#5d4030';
  ctx.lineWidth = 8;
  ctx.strokeRect(120, 70, 220, 170);
  ctx.beginPath();
  ctx.moveTo(230, 70);
  ctx.lineTo(230, 240);
  ctx.moveTo(120, 155);
  ctx.lineTo(340, 155);
  ctx.stroke();
  ctx.fillStyle = '#5d4030';
  ctx.fillRect(104, 240, 252, 12);
  // Hanging pans.
  for (let i = 0; i < 3; i += 1) {
    const px = 560 + i * 150;
    ctx.strokeStyle = '#3a2b20';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, 60);
    ctx.stroke();
    ctx.fillStyle = '#4a4a52';
    ellipse(ctx, px, 110, 42, 42);
    ctx.fillStyle = '#33333a';
    ellipse(ctx, px, 110, 28, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ellipse(ctx, px - 12, 96, 10, 6);
  }
  // The big oven, glowing, at the back of the kitchen.
  const flicker = 0.7 + Math.sin(time * 7) * 0.15 + Math.sin(time * 13) * 0.1;
  ctx.fillStyle = '#3f3f46';
  roundRect(ctx, 900, 300, 300, 200, 12);
  ctx.fill();
  ctx.fillStyle = `rgba(255, ${Math.floor(120 * flicker)}, 30, ${0.75 * flicker})`;
  roundRect(ctx, 930, 340, 240, 110, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 220, 120, 0.85)';
  roundRect(ctx, 950, 360, 200, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#2b2b31';
  ctx.fillRect(930, 470, 240, 30);
  ctx.fillStyle = '#d7dde6';
  for (let i = 0; i < 4; i += 1) ellipse(ctx, 960 + i * 55, 325, 10, 10);
  text(ctx, 'OVEN', 1050, 285, 26, '#fff3d6', 'center', '900');
  // Wooden counter with jars, a cutting board and plates — fills the band
  // between the wall and the floor so no bare sky shows indoors.
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(0, 470, FIELD.width, 16);
  ctx.fillStyle = '#a5713d';
  ctx.fillRect(0, 470, FIELD.width, 5);
  ctx.fillStyle = '#6f4523';
  ctx.fillRect(0, 486, FIELD.width, 59);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 200; x < FIELD.width; x += 260) {
    ctx.beginPath();
    ctx.moveTo(x, 486);
    ctx.lineTo(x, 545);
    ctx.stroke();
    ctx.fillStyle = '#d9b36a';
    ellipse(ctx, x + 90, 514, 7, 7);
  }
  // Jars and a cutting board on the counter.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  roundRect(ctx, 420, 424, 44, 46, 8);
  ctx.fill();
  ctx.fillStyle = '#c94f2e';
  roundRect(ctx, 426, 448, 32, 22, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  roundRect(ctx, 480, 430, 40, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#7a9e3f';
  roundRect(ctx, 486, 452, 28, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#d9b36a';
  roundRect(ctx, 640, 446, 90, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#8a6a3b';
  ctx.fillRect(730, 452, 26, 12);
  // Wood plank floor between counter and ground line.
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 545, FIELD.width, 75);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 565; y < 620; y += 18) ctx.fillRect(0, y, FIELD.width, 2);
  for (let x = 120; x < FIELD.width; x += 240) ctx.fillRect(x, 545, 2, 75);
  // Dust motes drifting in the warm kitchen air.
  for (let i = 0; i < 10; i += 1) {
    const mx = ((i * 173 + time * 8) % 1300 + 1300) % 1300 - 10;
    const my = 120 + ((i * 89 + time * 5) % 380);
    ctx.fillStyle = `rgba(255, 240, 200, ${0.12 + 0.1 * Math.sin(time + i)})`;
    ellipse(ctx, mx, my, 3, 3);
  }
  // Dusk over the last stretch: a warm wash across the wall and
  // fireflies drifting in the evening air, so the run home reads as
  // dusk falling, not just another dark room.
  if (dusk > 0) {
    ctx.fillStyle = `rgba(255, 140, 60, ${0.10 * dusk})`;
    ctx.fillRect(0, 0, FIELD.width, 620);
    for (let i = 0; i < 10; i += 1) {
      const fx = 140 + ((i * 127 + time * 12 * (1 + (i % 3))) % 1000);
      const fy = 110 + ((i * 61 + time * 9) % 350);
      const blink = 0.3 + 0.6 * Math.max(0, Math.sin(time * 2 + i * 2.1));
      ctx.fillStyle = `rgba(255, 244, 150, ${blink * 0.3 * dusk})`;
      ellipse(ctx, fx, fy, 9, 9);
      ctx.fillStyle = `rgba(255, 244, 150, ${blink * dusk})`;
      ellipse(ctx, fx, fy, 3, 3);
    }
  }
}

/** The turkey, drawn mid-run: fanned tail, flapping wing, bobbing head.
 *  `alert` is true while the farmer is close: the eye goes wide and the
 *  brow lifts. Squash & stretch come from the turkey's own timers. */
export function drawTurkey(ctx, turkey, time, alert = false) {
  const { x, y } = turkey;
  const h = turkey.displayHeight;
  const legSwing = Math.sin(turkey.runCycle * 2.4) * 10;
  const bob = turkey.onGround ? Math.abs(Math.sin(turkey.runCycle * 2.4)) * 3 : 0;
  const blink = turkey.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
  const squash = turkey.squash || 0;
  const stretch = turkey.stretch || 0;
  const sy = 1 + stretch * 0.12 - squash * 0.18;
  const sx = 1 - stretch * 0.08 + squash * 0.16;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  ctx.translate(x, y + h - bob);
  ctx.scale(sx, sy);

  // Tail fan, swaying with the run.
  ctx.save();
  ctx.translate(6, -h * 0.55);
  for (let i = 0; i < 5; i += 1) {
    const angle = -0.9 + i * 0.45 + Math.sin(turkey.runCycle * 2.4) * 0.03;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.tail[i % PALETTE.tail.length];
    ellipse(ctx, -26, 0, 12, 34);
    // Eye-spot on each tail feather.
    ctx.fillStyle = 'rgba(60, 25, 5, 0.55)';
    ellipse(ctx, -26, -16, 6, 9);
    ctx.fillStyle = 'rgba(255, 220, 150, 0.85)';
    ellipse(ctx, -26, -18, 3, 5);
    ctx.restore();
  }
  ctx.restore();

  // Legs with little three-toed feet.
  ctx.strokeStyle = '#e8a33c';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(34, -8);
  ctx.lineTo(34 + legSwing, 0);
  ctx.moveTo(48, -8);
  ctx.lineTo(48 - legSwing, 0);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const [fx, swing] of [[34, legSwing], [48, -legSwing]]) {
    ctx.beginPath();
    ctx.moveTo(fx + swing, 0);
    ctx.lineTo(fx + swing - 5, 4);
    ctx.moveTo(fx + swing, 0);
    ctx.lineTo(fx + swing + 5, 4);
    ctx.stroke();
  }

  // Body with scalloped feather rows and a warm belly.
  ctx.fillStyle = PALETTE.turkey;
  ellipse(ctx, 44, -h * 0.45, 40, h * 0.42);
  ctx.fillStyle = PALETTE.turkeyLight;
  ellipse(ctx, 52, -h * 0.38, 26, h * 0.28);
  ctx.strokeStyle = 'rgba(60, 25, 5, 0.35)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      ctx.beginPath();
      ctx.arc(28 + c * 18, -h * 0.62 + r * 11, 8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // Wing, flapping a little faster when airborne or dashing, with feather lines.
  const flap = turkey.onGround ? Math.sin(turkey.runCycle * 2.4) * 0.25 : -0.5;
  ctx.save();
  ctx.translate(38, -h * 0.5);
  ctx.rotate(flap);
  ctx.fillStyle = PALETTE.turkeyDark;
  ellipse(ctx, 0, 0, 24, 13);
  ctx.strokeStyle = 'rgba(255, 220, 170, 0.5)';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-14, i * 4);
    ctx.lineTo(14, i * 4 + 2);
    ctx.stroke();
  }
  ctx.restore();

  // Neck and head.
  const sliding = turkey.slidingNow;
  const headX = sliding ? 86 : 78;
  const headY = sliding ? -h * 0.42 : -h - 6;
  ctx.strokeStyle = PALETTE.turkey;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(70, -h * 0.62);
  ctx.lineTo(headX - 6, headY + 8);
  ctx.stroke();
  // Neck feather ruff.
  ctx.fillStyle = PALETTE.turkeyLight;
  ellipse(ctx, 72, -h * 0.66, 9, 7);
  ctx.fillStyle = PALETTE.head;
  ellipse(ctx, headX, headY, 15, 14);
  // Snood over the beak.
  ctx.fillStyle = PALETTE.wattle;
  ellipse(ctx, headX + 10, headY - 8, 3.5, 7);
  // Beak with nostril.
  ctx.fillStyle = PALETTE.beak;
  ctx.beginPath();
  ctx.moveTo(headX + 12, headY - 2);
  ctx.lineTo(headX + 30, headY + 3);
  ctx.lineTo(headX + 12, headY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(60, 25, 5, 0.6)';
  ellipse(ctx, headX + 18, headY + 1, 1.8, 1.4);
  // Wattle.
  ctx.fillStyle = PALETTE.wattle;
  ellipse(ctx, headX + 12, headY + 12, 5, 8);
  // Eye, wide with panic — wider still when the farmer is close.
  const eyeR = alert ? 6.5 : 5;
  ctx.fillStyle = '#fff';
  ellipse(ctx, headX + 4, headY - 5, eyeR, eyeR + 1);
  ctx.fillStyle = '#1c1c1c';
  ellipse(ctx, headX + 6, headY - 5, 2.5, 3.5);
  ctx.fillStyle = '#fff';
  ellipse(ctx, headX + 7, headY - 7, 1.2, 1.2);
  if (alert) {
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(headX - 2, headY - 13);
    ctx.lineTo(headX + 10, headY - 15);
    ctx.stroke();
  }
  ctx.restore();
}

/** The farmer, in hot pursuit with his pitchfork. */
export function drawFarmer(ctx, farmer, world, time) {
  // Keep the farmer on screen once he has closed in; at the start he is
  // off the left edge, so the player sees the gap open up as he chases.
  const x = farmer.displayX;
  const y = FIELD.groundY;
  const legSwing = Math.sin(farmer.runCycle * 2.2) * 12;
  const searching = farmer.state === FARMER_STATE.SEARCH;
  const lunging = farmer.state === FARMER_STATE.LUNGE;
  const grabbing = farmer.state === FARMER_STATE.GRAB;
  const idle = farmer.state === FARMER_STATE.IDLE;
  ctx.save();
  ctx.translate(x, y);

  // Legs with boots.
  ctx.strokeStyle = '#2e3d55';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const speed = idle || grabbing || searching ? 0 : legSwing;
  ctx.beginPath();
  ctx.moveTo(30, -58);
  ctx.lineTo(30 + speed, -6);
  ctx.moveTo(48, -58);
  ctx.lineTo(48 - speed, -6);
  ctx.stroke();
  ctx.fillStyle = '#241d18';
  ellipse(ctx, 30 + speed, -2, 10, 5);
  ellipse(ctx, 48 - speed, -2, 10, 5);

  // Overalls with pocket, stitching and belt.
  ctx.fillStyle = PALETTE.farmerOveralls;
  roundRect(ctx, 14, -118, 58, 64, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, -104, 20, 16);
  ctx.beginPath();
  ctx.moveTo(14, -88);
  ctx.lineTo(72, -88);
  ctx.stroke();
  ctx.fillStyle = '#ffd94a';
  ctx.fillRect(36, -118, 6, 60);
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(14, -120, 58, 6);
  // Shirt with collar and rolled sleeves.
  ctx.fillStyle = PALETTE.farmerShirt;
  roundRect(ctx, 10, -138, 66, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#a33327';
  ctx.beginPath();
  ctx.moveTo(36, -138);
  ctx.lineTo(44, -128);
  ctx.lineTo(52, -138);
  ctx.closePath();
  ctx.fill();

  // Arms: pumping while running, shading eyes while searching, up in triumph.
  ctx.strokeStyle = PALETTE.farmerShirt;
  ctx.lineWidth = 9;
  ctx.beginPath();
  if (grabbing) {
    ctx.moveTo(20, -130);
    ctx.lineTo(-6, -168);
    ctx.moveTo(66, -130);
    ctx.lineTo(92, -168);
  } else if (searching) {
    ctx.moveTo(66, -130);
    ctx.lineTo(84, -158);
    ctx.moveTo(20, -130);
    ctx.lineTo(4, -108);
  } else {
    ctx.moveTo(20, -130);
    ctx.lineTo(2, -104 + (lunging ? -14 : speed * 0.5));
    ctx.moveTo(66, -130);
    ctx.lineTo(86, -108 - speed * 0.5);
  }
  ctx.stroke();
  // Skin forearms and hands.
  ctx.strokeStyle = PALETTE.farmerSkin;
  ctx.lineWidth = 7;
  ctx.beginPath();
  if (grabbing) {
    ctx.moveTo(-6, -168);
    ctx.lineTo(-10, -178);
    ctx.moveTo(92, -168);
    ctx.lineTo(96, -178);
  } else if (searching) {
    ctx.moveTo(84, -158);
    ctx.lineTo(88, -168);
  } else {
    ctx.moveTo(2, -104 + (lunging ? -14 : speed * 0.5));
    ctx.lineTo(-2, -96 + (lunging ? -14 : speed * 0.5));
    ctx.moveTo(86, -108 - speed * 0.5);
    ctx.lineTo(90, -100 - speed * 0.5);
  }
  ctx.stroke();

  // Head, big white moustache, angry brows and straw hat.
  ctx.fillStyle = PALETTE.farmerSkin;
  ellipse(ctx, 44, -156, 17, 18);
  ctx.fillStyle = '#e8e0cc';
  ellipse(ctx, 44, -142, 15, 10);
  ctx.fillStyle = '#1c1c1c';
  ellipse(ctx, 50, -160, 2.5, 3);
  ellipse(ctx, 38, -160, 2.5, 3);
  ctx.fillStyle = '#fff';
  ellipse(ctx, 51, -161, 0.9, 0.9);
  // Angry eyebrows, steeper when lunging.
  ctx.strokeStyle = '#e8e0cc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(32, -168);
  ctx.lineTo(42, lunging ? -172 : -170);
  ctx.moveTo(56, -168);
  ctx.lineTo(46, lunging ? -172 : -170);
  ctx.stroke();
  // Open mouth when lunging or grabbing.
  if (lunging || grabbing) {
    ctx.fillStyle = '#5d1a10';
    ellipse(ctx, 44, -140, 5, 6);
  }
  ctx.fillStyle = PALETTE.farmerHat;
  ellipse(ctx, 44, -172, 26, 8);
  ctx.fillRect(28, -196, 32, 24);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  ctx.fillRect(28, -178, 32, 4);
  ctx.fillStyle = '#a33327';
  ctx.fillRect(28, -178, 32, 6);

  // Pitchfork, held high, with a steel glint.
  ctx.save();
  ctx.translate(86, -120);
  ctx.rotate(lunging ? -0.5 : -0.25);
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 60);
  ctx.lineTo(0, -70);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 230, 180, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1, 50);
  ctx.lineTo(-1, -60);
  ctx.stroke();
  ctx.strokeStyle = '#c9ced6';
  ctx.lineWidth = 4;
  for (const dx of [-10, 0, 10]) {
    ctx.beginPath();
    ctx.moveTo(dx, -70);
    ctx.lineTo(dx, -92);
    ctx.stroke();
  }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.lineTo(0, -90);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // The farmer's speech bubble — only while he is actually on screen, so
  // it never floats alone when he has fallen too far behind to see.
  if (searching && x > -40) {
    ctx.fillStyle = 'rgba(43, 24, 12, 0.85)';
    roundRect(ctx, Math.max(120, x - 30), y - 252, 300, 40, 12);
    ctx.fill();
    text(ctx, 'Where did that bird go…?', Math.max(270, x + 120), y - 224, 20, '#fff8ec', 'center');
  }
  // Beaten at the edge of the woods: the same bubble, admitting defeat.
  if (idle && x > -40) {
    ctx.fillStyle = 'rgba(43, 24, 12, 0.85)';
    roundRect(ctx, Math.max(120, x - 30), y - 252, 300, 40, 12);
    ctx.fill();
    text(ctx, 'You win this time, bird…', Math.max(270, x + 120), y - 224, 20, '#fff8ec', 'center');
  }
}

/** One obstacle, drawn for its kind. */
export function drawObstacle(ctx, obstacle, world, time) {
  let { x, y, width, height } = obstacle;
  // A shelter haystack rustles while the turkey hides in it.
  if (obstacle.shelter) x += Math.sin(time * 25) * 2;
  switch (obstacle.kind) {
    case 'hay': {
      const grad = ctx.createLinearGradient(x, y, x, y + height);
      grad.addColorStop(0, '#f2c94c');
      grad.addColorStop(1, '#d9a41e');
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, width, height, 12);
      ctx.fill();
      ctx.strokeStyle = '#8a6a3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + width * 0.3, y + 2);
      ctx.lineTo(x + width * 0.3, y + height - 2);
      ctx.moveTo(x + width * 0.68, y + 2);
      ctx.lineTo(x + width * 0.68, y + height - 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150, 100, 20, 0.5)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + 6, y + (height / 4) * i);
        ctx.lineTo(x + width - 6, y + (height / 4) * i);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 240, 180, 0.5)';
      roundRect(ctx, x + 8, y + 6, width - 16, 8, 4);
      ctx.fill();
      break;
    }
    case 'fence': {
      ctx.fillStyle = '#7a4a24';
      for (const px of [x, x + width - 8]) {
        ctx.beginPath();
        ctx.moveTo(px, y - 6);
        ctx.lineTo(px + 4, y - 12);
        ctx.lineTo(px + 8, y - 6);
        ctx.lineTo(px + 8, y + height);
        ctx.lineTo(px, y + height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#a5713d';
      roundRect(ctx, x - 6, y + 8, width + 12, 8, 3);
      ctx.fill();
      roundRect(ctx, x - 6, y + 26, width + 12, 8, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 220, 170, 0.35)';
      ctx.fillRect(x - 6, y + 8, width + 12, 2);
      break;
    }
    case 'puddle': {
      // High-contrast gravy: dark rich base, bright gold surface and rim,
      // two ripple rings and a big outlined label, so it reads from far
      // away against the dirt. While it is still approaching, a red
      // warning badge bobs above it.
      const cx = x + width / 2;
      const gy = FIELD.groundY;
      const ahead = obstacle.x - world.turkey.x;
      if (ahead > 0 && ahead < 700) {
        const warnY = gy - 66 + Math.sin(time * 5 + obstacle.phase) * 3;
        ctx.fillStyle = '#ff5a3c';
        ellipse(ctx, cx, warnY, 14, 14);
        ctx.strokeStyle = '#fff8ec';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, warnY, 14, 14, 0, 0, Math.PI * 2);
        ctx.stroke();
        text(ctx, '!', cx, warnY + 6, 18, '#fff8ec', 'center', '900');
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ellipse(ctx, cx, gy + 2, width / 2 + 4, 8);
      ctx.fillStyle = PALETTE.gravyDeep;
      ellipse(ctx, cx, gy - 4, width / 2, 11);
      ctx.fillStyle = PALETTE.gravySurface;
      ellipse(ctx, cx, gy - 5, width / 2 - 6, 8);
      ctx.strokeStyle = PALETTE.gravyRim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, gy - 4, width / 2, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 217, 74, 0.7)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 2; r += 1) {
        const ripple = ((time * 0.8 + obstacle.phase + r * 0.5) % 1);
        ctx.beginPath();
        ctx.ellipse(cx, gy - 4, (width / 2) * ripple, 10 * ripple, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 220, 150, 0.6)';
      ellipse(ctx, cx - 18, gy - 7, 22, 4);
      outlineText(ctx, 'GRAVY!', cx, gy - 26, 18, PALETTE.gravyRim, 'center');
      break;
    }
    case 'pumpkin': {
      const grad = ctx.createRadialGradient(
        x + width / 2 - 12, y + height / 2 - 14, 6,
        x + width / 2, y + height / 2, width / 2 + 6,
      );
      grad.addColorStop(0, '#ffb347');
      grad.addColorStop(0.6, '#e86a1c');
      grad.addColorStop(1, '#c94f14');
      ctx.fillStyle = grad;
      ellipse(ctx, x + width / 2, y + height / 2, width / 2, height / 2);
      ctx.strokeStyle = 'rgba(140, 60, 5, 0.6)';
      ctx.lineWidth = 3;
      for (const dx of [-16, 0, 16]) {
        ctx.beginPath();
        ctx.ellipse(x + width / 2 + dx * 0.4, y + height / 2, 8, height / 2 - 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#5d8a3c';
      ctx.fillRect(x + width / 2 - 3, y - 8, 6, 12);
      ctx.beginPath();
      ctx.moveTo(x + width / 2 + 3, y - 6);
      ctx.quadraticCurveTo(x + width / 2 + 16, y - 12, x + width / 2 + 22, y - 2);
      ctx.lineTo(x + width / 2 + 14, y + 2);
      ctx.quadraticCurveTo(x + width / 2 + 10, y - 4, x + width / 2 + 3, y - 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 200, 0.5)';
      ellipse(ctx, x + width / 2 - 14, y + height / 2 - 14, 10, 6);
      break;
    }
    case 'beam': {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x + 6, y + height, width - 12, 5);
      const grad = ctx.createLinearGradient(x, y, x, y + height);
      grad.addColorStop(0, '#8a5a30');
      grad.addColorStop(1, '#5d3a1e');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = '#4a4a52';
      ctx.fillRect(x - 4, y - 4, 10, height + 8);
      ctx.fillRect(x + width - 6, y - 4, 10, height + 8);
      ctx.fillStyle = 'rgba(255, 220, 170, 0.3)';
      ctx.fillRect(x, y + 2, width, 3);
      text(ctx, 'DUCK!', x + width / 2, y - 12, 16, '#ffe9b8', 'center');
      break;
    }
    case 'ovenvent': {
      // The flame the player sees is the flame that burns: both read the
      // world's own clock, never the wall clock, so the picture and the
      // hit box can never drift apart.
      const flame = world.flameHeight(obstacle, world.time);
      const danger = world.ventDangerHeight(obstacle, world.time);
      const charging = world.ventCharging(obstacle, world.time);
      ctx.fillStyle = '#4a4a52';
      roundRect(ctx, x, FIELD.groundY - 22, width, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#2b2b31';
      ctx.lineWidth = 3;
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + (width / 5) * i, FIELD.groundY - 20);
        ctx.lineTo(x + (width / 5) * i, FIELD.groundY - 4);
        ctx.stroke();
      }
      // Roaring flame: bright layered fire. Simmering flame: dim embers,
      // so a safe vent reads as safe at a glance.
      const palette = danger > 0
        ? [[1, '#d94f30', '#ff7a2e'], [0.7, '#ff7a2e', '#ffe066'], [0.42, '#ffe066', '#fff8c8']]
        : [[1, '#7a3b1e', '#c96a2e'], [0.7, '#8a4a22', '#d98a3e'], [0.42, '#c96a2e', '#e8a33c']];
      // Layered flames: red edge, orange body, yellow heart, breathing.
      const flicker = 0.85 + Math.sin(time * 11 + obstacle.phase) * 0.15;
      for (const [scale, c0, c1] of palette) {
        const fg = ctx.createLinearGradient(0, FIELD.groundY - flame * scale, 0, FIELD.groundY);
        fg.addColorStop(0, c1);
        fg.addColorStop(1, c0);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(x + 8, FIELD.groundY);
        for (let i = 0; i <= 4; i += 1) {
          const fx = x + 8 + ((width - 16) / 4) * i;
          ctx.lineTo(fx, FIELD.groundY - flame * scale * flicker * (i % 2 === 0 ? 1 : 0.55));
        }
        ctx.lineTo(x + width - 8, FIELD.groundY);
        ctx.closePath();
        ctx.fill();
      }
      // Charging telegraph: the flame is about to roar — a pulsing glow
      // on the floor and a warning badge above the vent.
      if (charging) {
        const pulse = 0.5 + Math.sin(time * 10) * 0.3;
        ctx.fillStyle = `rgba(255, 90, 60, ${pulse * 0.3})`;
        ellipse(ctx, x + width / 2, FIELD.groundY - 4, width, 12);
        outlineText(ctx, '!', x + width / 2, FIELD.groundY - flame - 66, 26, '#ff5a3c', 'center');
      }
      // A wisp of smoke.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + width / 2, FIELD.groundY - flame - 6);
      ctx.quadraticCurveTo(x + width / 2 + 10 + Math.sin(time * 3) * 6, FIELD.groundY - flame - 30, x + width / 2 - 4, FIELD.groundY - flame - 52);
      ctx.stroke();
      break;
    }
    case 'knife': {
      // The blade the player sees is the blade that cuts: same clock as
      // the hit box, so the swing never lies about where it is.
      const box = world.knifeBox(obstacle, world.time);
      // Floor warning: while the blade hangs near straight down, the
      // floor it sweeps glows red; a flash at the tip marks the blade
      // falling toward the floor.
      const reach = Math.sin(KNIFE.swing) * KNIFE.length;
      const closeness = 1 - Math.min(1, Math.abs(box.swing) / 0.6);
      const falling = box.swing * box.swingVel < 0;
      if (Math.abs(box.swing) < 0.6) {
        ctx.fillStyle = `rgba(255, 60, 40, ${0.05 + closeness * 0.15})`;
        ctx.fillRect(box.pivotX - reach, FIELD.groundY - 6, reach * 2, 6);
      }
      if (falling && Math.abs(box.swing) < 0.35) {
        const flash = 0.6 + Math.sin(time * 14) * 0.4;
        ctx.strokeStyle = `rgba(255, 255, 255, ${flash})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(box.tipX - 12, box.tipY);
        ctx.lineTo(box.tipX + 12, box.tipY);
        ctx.moveTo(box.tipX, box.tipY - 12);
        ctx.lineTo(box.tipX, box.tipY + 12);
        ctx.stroke();
      }
      // The rail the knife hangs from.
      ctx.strokeStyle = '#2b2b31';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(box.pivotX - 70, box.pivotY - 8);
      ctx.lineTo(box.pivotX + 70, box.pivotY - 8);
      ctx.stroke();
      ctx.strokeStyle = '#2b2b31';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(box.pivotX, box.pivotY - 8);
      ctx.lineTo(box.pivotX, box.pivotY);
      ctx.stroke();
      // A real blade: a tapered steel wedge from pivot to tip, not a line.
      const angle = Math.atan2(box.tipY - box.pivotY, box.tipX - box.pivotX);
      const px = Math.cos(angle + Math.PI / 2);
      const py = Math.sin(angle + Math.PI / 2);
      const grad = ctx.createLinearGradient(box.pivotX, box.pivotY, box.tipX, box.tipY);
      grad.addColorStop(0, '#eef2f6');
      grad.addColorStop(0.7, '#c3ccd6');
      grad.addColorStop(1, '#9aa3b0');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(box.pivotX + px * 9, box.pivotY + py * 9);
      ctx.lineTo(box.tipX, box.tipY);
      ctx.lineTo(box.pivotX - px * 9, box.pivotY - py * 9);
      ctx.closePath();
      ctx.fill();
      // Cutting edge and glint down the blade.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(box.pivotX + px * 6, box.pivotY + py * 6);
      ctx.lineTo(box.tipX, box.tipY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(box.pivotX, box.pivotY);
      ctx.lineTo(box.pivotX + (box.tipX - box.pivotX) * 0.7, box.pivotY + (box.tipY - box.pivotY) * 0.7);
      ctx.stroke();
      // Wooden handle at the pivot end.
      ctx.save();
      ctx.translate(box.pivotX, box.pivotY);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = PALETTE.knifeHandle;
      roundRect(ctx, -9, -34, 18, 34, 7);
      ctx.fill();
      ctx.fillStyle = '#d9b36a';
      ellipse(ctx, 0, -24, 2.5, 2.5);
      ellipse(ctx, 0, -12, 2.5, 2.5);
      ctx.restore();
      break;
    }
    case 'pot': {
      const grad = ctx.createLinearGradient(x, y, x, y + height);
      grad.addColorStop(0, '#55555e');
      grad.addColorStop(1, '#2b2b31');
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, width, height, 10);
      ctx.fill();
      ctx.fillStyle = '#8a5a30';
      ellipse(ctx, x + width / 2, y + 6, width / 2 - 4, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ellipse(ctx, x + width / 2 - 14, y + 22, 10, 5);
      ctx.fillStyle = '#d9b36a';
      ellipse(ctx, x + width / 2, y + 2, 5, 4);
      // Steam.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 3;
      for (const dx of [-16, 4, 22]) {
        ctx.beginPath();
        ctx.moveTo(x + width / 2 + dx, y - 6);
        ctx.quadraticCurveTo(x + width / 2 + dx + 8, y - 24, x + width / 2 + dx - 2, y - 40);
        ctx.stroke();
      }
      break;
    }
    case 'rollingpin': {
      const roll = (time * 6 + obstacle.phase) % (Math.PI * 2);
      ctx.save();
      ctx.translate(x + width / 2, y + height / 2);
      ctx.rotate(roll * 0.2);
      const grad = ctx.createLinearGradient(0, -height / 2, 0, height / 2);
      grad.addColorStop(0, '#e8c88a');
      grad.addColorStop(1, '#c9a35c');
      ctx.fillStyle = grad;
      roundRect(ctx, -width / 2, -height / 2, width, height, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 85, 40, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-width / 2 + 6, -4);
      ctx.lineTo(width / 2 - 6, -4);
      ctx.moveTo(-width / 2 + 6, 4);
      ctx.lineTo(width / 2 - 6, 4);
      ctx.stroke();
      ctx.fillStyle = '#8a6a3b';
      ellipse(ctx, -width / 2 - 4, 0, 6, 9);
      ellipse(ctx, width / 2 + 4, 0, 6, 9);
      ctx.restore();
      break;
    }
    default:
      break;
  }
}

function drawPickup(ctx, pickup, time) {
  const bobY = Math.sin(pickup.bob) * 5;
  const x = pickup.x;
  const y = pickup.y + bobY;
  // Soft halo so pickups read at a glance.
  const halo = ctx.createRadialGradient(x, y, 2, x, y, 34);
  halo.addColorStop(0, pickup.kind === 'wishbone' ? 'rgba(255, 217, 74, 0.4)' : 'rgba(255, 217, 74, 0.22)');
  halo.addColorStop(1, 'rgba(255, 217, 74, 0)');
  ctx.fillStyle = halo;
  ellipse(ctx, x, y, 34, 34);
  if (pickup.kind === 'corn') {
    ctx.fillStyle = PALETTE.cornHusk;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 12);
    ctx.lineTo(x - 20, y + 26);
    ctx.lineTo(x - 4, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 12);
    ctx.lineTo(x + 20, y + 26);
    ctx.lineTo(x + 4, y + 20);
    ctx.closePath();
    ctx.fill();
    const grad = ctx.createLinearGradient(x - 11, y - 15, x + 11, y + 15);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(1, '#e8a41e');
    ctx.fillStyle = grad;
    ellipse(ctx, x, y, 11, 15);
    ctx.fillStyle = '#c98f1a';
    for (let r = -1; r <= 1; r += 1) {
      for (let c = -1; c <= 1; c += 1) {
        ctx.beginPath();
        ctx.arc(x + c * 5, y + r * 7 - 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pickup.kind === 'wishbone') {
    // Sparkle star, pulsing with time.
    const pulse = 0.7 + 0.3 * Math.sin(time * 6 + pickup.bob);
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 2;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.moveTo(x, y - 26);
    ctx.lineTo(x, y - 12);
    ctx.moveTo(x - 12, y - 20);
    ctx.lineTo(x - 4, y - 14);
    ctx.moveTo(x + 12, y - 20);
    ctx.lineTo(x + 4, y - 14);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const grad = ctx.createLinearGradient(x - 12, y - 12, x + 12, y + 14);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(1, '#e8a41e');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + 14);
    ctx.lineTo(x - 12, y - 12);
    ctx.moveTo(x, y + 14);
    ctx.lineTo(x + 12, y - 12);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ellipse(ctx, x - 12, y - 12, 4, 4);
    ellipse(ctx, x + 12, y - 12, 4, 4);
  } else if (pickup.kind === 'acorn') {
    // An acorn with its cap, pulsing sparkle: a decoy waiting to be
    // picked up and thrown at the farmer.
    const pulse = 0.7 + 0.3 * Math.sin(time * 6 + pickup.bob);
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 2;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x, y - 14);
    ctx.moveTo(x - 12, y - 22);
    ctx.lineTo(x - 4, y - 15);
    ctx.moveTo(x + 12, y - 22);
    ctx.lineTo(x + 4, y - 15);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(x, y - 6, 11, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c98f2e';
    ellipse(ctx, x, y + 2, 10, 12);
    ctx.fillStyle = '#e8b06a';
    ellipse(ctx, x - 3, y, 3, 6);
    ctx.fillStyle = 'rgba(60, 25, 5, 0.5)';
    ellipse(ctx, x, y - 8, 2, 2);
  } else {
    // Pumpkin pie slice with cream and a cherry.
    const grad = ctx.createLinearGradient(x, y - 14, x, y + 15);
    grad.addColorStop(0, '#f28c2e');
    grad.addColorStop(1, '#d95f1e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 10);
    ctx.lineTo(x + 16, y + 10);
    ctx.lineTo(x, y - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2d8a0';
    ctx.fillRect(x - 16, y + 10, 32, 5);
    ctx.fillStyle = '#fff8ec';
    ellipse(ctx, x, y - 6, 6, 5);
    ctx.fillStyle = '#c0392b';
    ellipse(ctx, x, y - 10, 3, 3);
  }
}

/** The HUD: score, distance, feathers, stage, dash meter, progress bar. */
export function drawHUD(ctx, world, muted) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 16, 14, 560, 64, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 592, 14, 168, 64, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 776, 14, 190, 64, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 982, 14, 282, 64, 12);
  ctx.fill();
  ctx.restore();
  // Thin light rims on the panels.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  for (const [px, pw] of [[16, 560], [592, 168], [776, 190], [982, 282]]) {
    roundRect(ctx, px, 14, pw, 64, 12);
    ctx.stroke();
  }
  text(ctx, `SCORE  ${Math.floor(world.score)}`, 36, 44, 26, PALETTE.text);
  text(ctx, `${Math.floor(world.distance)} m / ${ESCAPE_DISTANCE} m`, 36, 68, 18, PALETTE.muted);
  text(ctx, world.stage.name, 556, 44, 18, PALETTE.gold, 'right', '900');
  text(ctx, `BEST ${Math.floor(world.best)}`, 556, 68, 16, PALETTE.muted, 'right');

  // Feathers (lives), with a shine.
  const FEATHER_COLORS = ['#e8a33c', '#d2691e', '#a0522d', '#c97b1e'];
  for (let i = 0; i < FEATHERS; i += 1) {
    const fx = 628 + i * 38;
    const fy = 42;
    ctx.save();
    ctx.translate(fx, fy);
    if (i < world.feathers) {
      ctx.fillStyle = FEATHER_COLORS[i % FEATHER_COLORS.length];
      ctx.rotate(-0.5);
      ellipse(ctx, 0, 0, 9, 18);
      ctx.fillStyle = 'rgba(255, 220, 150, 0.8)';
      ellipse(ctx, 0, -8, 3, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ellipse(ctx, -3, -10, 2, 4);
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.lineTo(8, 14);
      ctx.moveTo(8, -14);
      ctx.lineTo(-8, 14);
      ctx.stroke();
    }
    ctx.restore();
  }
  text(ctx, 'FEATHERS', 685, 70, 12, PALETTE.muted, 'center');

  // Dash meter, glowing when ready.
  text(ctx, 'DASH  [SHIFT]', 792, 40, 15, PALETTE.muted);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundRect(ctx, 792, 48, 158, 12, 6);
  ctx.fill();
  const dashFill = world.turkey.dashReady ? 1 : 1 - world.turkey.dashCooldown / 2;
  ctx.fillStyle = world.turkey.dashReady ? '#8be28b' : '#e8a33c';
  if (world.turkey.dashReady) {
    ctx.save();
    ctx.shadowColor = '#8be28b';
    ctx.shadowBlur = 10;
    roundRect(ctx, 792, 48, 158 * Math.max(0, dashFill), 12, 6);
    ctx.fill();
    ctx.restore();
  } else {
    roundRect(ctx, 792, 48, 158 * Math.max(0, dashFill), 12, 6);
    ctx.fill();
  }

  // Farmer proximity warning, by his real distance to the turkey.
  if (world.farmer.distanceToTurkey < 200 && !world.over) {
    const flash = 0.6 + Math.sin(world.time * 8) * 0.4;
    ctx.fillStyle = `rgba(255, 60, 40, ${flash * 0.85})`;
    roundRect(ctx, 982, 14, 282, 64, 12);
    ctx.fill();
    text(ctx, 'THE FARMER IS CLOSE!', 1123, 55, 20, '#fff', 'center', '900');
  } else {
    text(ctx, muted ? 'SOUND OFF  [M]' : 'SOUND ON  [M]', 1123, 44, 17, PALETTE.muted, 'center');
    text(ctx, 'PAUSE  [P]', 1123, 66, 15, PALETTE.muted, 'center');
  }

  // Progress bar: the whole escape, with a turkey marker and a freedom flag.
  const barX = 16;
  const barY = 86;
  const barW = 1248;
  const frac = Math.min(1, world.distance / ESCAPE_DISTANCE);
  ctx.fillStyle = 'rgba(20, 12, 6, 0.55)';
  roundRect(ctx, barX, barY, barW, 10, 5);
  ctx.fill();
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, '#ffd94a');
  barGrad.addColorStop(1, '#e86a1c');
  ctx.fillStyle = barGrad;
  if (frac > 0.005) {
    roundRect(ctx, barX, barY, Math.max(12, barW * frac), 10, 5);
    ctx.fill();
  }
  const mx = barX + barW * frac;
  ctx.fillStyle = '#fff8ec';
  ellipse(ctx, mx, barY + 5, 7, 6);
  ctx.fillStyle = PALETTE.beak;
  ctx.beginPath();
  ctx.moveTo(mx + 6, barY + 3);
  ctx.lineTo(mx + 13, barY + 5);
  ctx.lineTo(mx + 6, barY + 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX + barW - 2, barY - 14);
  ctx.lineTo(barX + barW - 2, barY + 5);
  ctx.stroke();
  ctx.fillStyle = '#2e7d32';
  ctx.beginPath();
  ctx.moveTo(barX + barW - 2, barY - 14);
  ctx.lineTo(barX + barW + 12, barY - 10);
  ctx.lineTo(barX + barW - 2, barY - 6);
  ctx.closePath();
  ctx.fill();

  // Stage banner, sliding in as it appears (not over the end screen).
  if (world.stageFlash > 0 && !world.over) {
    const alpha = Math.min(1, world.stageFlash);
    const slide = (1 - alpha) * -36;
    ctx.fillStyle = `rgba(43, 24, 12, ${0.75 * alpha})`;
    roundRect(ctx, 390, 150 + slide, 500, 90, 16);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 217, 74, ${0.6 * alpha})`;
    ctx.lineWidth = 2;
    roundRect(ctx, 390, 150 + slide, 500, 90, 16);
    ctx.stroke();
    outlineText(ctx, world.stage.name, 640, 200 + slide, 40, PALETTE.gold, 'center');
    text(ctx, world.stage.tip || 'Keep running!', 640, 228 + slide, 18, PALETTE.text, 'center');
  }

  // Rest-stop banner, a smaller echo of the stage banner.
  if (world.restFlash > 0 && !world.over) {
    const alpha = Math.min(1, world.restFlash);
    const slide = (1 - alpha) * -24;
    ctx.fillStyle = `rgba(43, 24, 12, ${0.75 * alpha})`;
    roundRect(ctx, 470, 268 + slide, 340, 60, 14);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 217, 74, ${0.6 * alpha})`;
    ctx.lineWidth = 2;
    roundRect(ctx, 470, 268 + slide, 340, 60, 14);
    ctx.stroke();
    outlineText(ctx, 'REST', 640, 300 + slide, 26, PALETTE.gold, 'center');
    text(ctx, 'Catch your breath — the kitchen is next', 640, 322 + slide, 14, PALETTE.text, 'center');
  }

  // On-screen buttons for mouse players. (No arrow glyphs here: the
  // canvas font renders ↓ as a thin vertical line.)
  text(ctx, 'JUMP: SPACE / CLICK  •  SLIDE: DOWN  •  DASH: SHIFT', 640, 706, 15, 'rgba(255, 248, 236, 0.85)', 'center');
}

/** The title screen, over a live farmyard scene. */
export function drawTitle(ctx, world, ui, time) {
  ctx.fillStyle = 'rgba(43, 24, 12, 0.42)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Vignette so the logo pops.
  const vig = ctx.createRadialGradient(640, 300, 180, 640, 360, 760);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(30, 15, 5, 0.4)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Best-escape chip, top right — only a real stored best, never the
  // staged run's own score.
  const storedBest = world.storedBest ?? world.best;
  if (storedBest > 0) {
    ctx.fillStyle = 'rgba(43, 24, 12, 0.8)';
    roundRect(ctx, 1050, 16, 214, 44, 22);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ellipse(ctx, 1078, 38, 8, 8);
    text(ctx, `BEST ESCAPE  ${Math.floor(storedBest)}`, 1092, 46, 17, PALETTE.text, 'left', '900');
  }
  const bob = Math.sin(time * 1.5) * 3;
  outlineText(ctx, 'GOBBLE & GO!', 640, 150 + bob, 84, '#ffd94a', 'center');
  outlineText(ctx, 'THE GREAT THANKSGIVING ESCAPE', 640, 200 + bob, 30, '#fff8ec', 'center');
  text(ctx, 'Thanksgiving dinner is at 6. You are the main course. Run.', 640, 240 + bob, 22, PALETTE.text, 'center');

  // The turkey, big and defiant, centre stage, with a ground shadow —
  // small enough now that the whole bird shows above the info pill
  // instead of hiding half its body behind it.
  ctx.fillStyle = 'rgba(30, 15, 5, 0.3)';
  ellipse(ctx, 640, 482, 95, 12);
  const big = {
    x: 560, y: 430, width: 86, height: 62, onGround: true, runCycle: time * 2,
    slidingNow: false, dashingNow: false, invulnerable: 0, displayHeight: 62,
    squash: 0, stretch: 0,
  };
  ctx.save();
  ctx.translate(640, 390);
  ctx.scale(1.35, 1.35);
  ctx.translate(-603, -430);
  drawTurkey(ctx, big, time);
  ctx.restore();
  text(ctx, '“Not today, farmer.”', 640, 500, 20, '#ffe9b8', 'center');

  // The info pill: wide enough that every line fits inside it at 17 px
  // (measured in the browser: the longest line is 557 px; the pill is
  // 720 px, so no line touches the edge).
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 280, 510, 720, 92, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 280, 510, 720, 92, 14);
  ctx.stroke();
  text(ctx, 'SPACE / CLICK — jump ×2      DOWN — slide / hide in the hay', 640, 536, 17, PALETTE.text, 'center');
  text(ctx, 'SHIFT — dash through gravy      Corn, wishbones, pie — grab them', 640, 562, 17, PALETTE.text, 'center');
  text(ctx, 'Farmyard → Barn → Kitchen → the Woods. 850 m to freedom.', 640, 588, 15, PALETTE.muted, 'center');

  // Pulsing glow behind the start button.
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  const glow = ctx.createRadialGradient(640, 636, 10, 640, 636, 210);
  glow.addColorStop(0, `rgba(255, 179, 71, ${0.35 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(400, 580, 480, 150);
  drawButton(ctx, ui, 'start', 490, 614, 300, 54, 'START THE ESCAPE', 'or press SPACE');
}

/** How the escape reads, by how many feathers the turkey kept. */
function escapeRating(world) {
  if (world.feathers >= 4) return 'Clean escape! Not a feather lost.';
  if (world.feathers >= 3) return 'A smooth getaway — barely ruffled.';
  if (world.feathers === 2) return 'A narrow escape — the farmer was close.';
  return 'Close call! One feather to spare.';
}

/** The end screen: caught by the farmer, or pardoned in the woods. */
export function drawEnd(ctx, world, ui, time = 0) {
  const escaped = world.escaped;
  ctx.fillStyle = escaped ? 'rgba(20, 60, 25, 0.55)' : 'rgba(60, 10, 5, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  if (escaped) {
    // Confetti, deterministic in (index, time) so the shot is repeatable.
    for (let i = 0; i < 60; i += 1) {
      const cx = (i * 97 + time * 40 * (1 + (i % 3))) % 1280;
      const cy = (i * 53 + time * 90 * (1 + (i % 2))) % 720;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * 0.7 + time * 0.8) % (Math.PI * 2));
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    outlineText(ctx, 'PARDONED!', 640, 190, 88, '#8be28b', 'center');
    text(ctx, 'You made it to the woods. Thanksgiving is saved — for you, anyway.', 640, 240, 24, PALETTE.text, 'center');
    text(ctx, 'The farmer gave up at the edge of the woods.', 640, 274, 20, PALETTE.muted, 'center');
  } else {
    outlineText(ctx, 'CAUGHT!', 640, 190, 88, '#ff5a3c', 'center');
    text(ctx, 'Dinner is served… and you are it.', 640, 240, 24, PALETTE.text, 'center');
    text(ctx, 'The farmer is already sharpening the carving knife.', 640, 274, 20, PALETTE.muted, 'center');
  }
  const isBest = world.score > 0 && Math.floor(world.score) >= Math.floor(world.best);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 440, 306, 400, 162, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 440, 306, 400, 162, 16);
  ctx.stroke();
  if (isBest) {
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, 540, 292, 200, 36, 18);
    ctx.fill();
    text(ctx, '★ NEW BEST! ★', 640, 317, 20, '#3a2410', 'center', '900');
  }
  text(ctx, `FINAL SCORE  ${Math.floor(world.score)}`, 640, 356, 30, PALETTE.gold, 'center', '900');
  text(ctx, `Distance  ${Math.floor(world.distance)} m`, 640, 390, 20, PALETTE.text, 'center');
  text(ctx, `BEST  ${Math.floor(world.bestDistance ?? world.distance)} m`, 640, 424, 26, PALETTE.gold, 'center', '900');
  text(ctx, escaped
    ? `Escape bonus +500  •  ${Math.floor(world.time)} s  •  ${world.hidesUsed} hideout${world.hidesUsed === 1 ? '' : 's'}  •  ${world.decoysUsed} decoy${world.decoysUsed === 1 ? '' : 's'}  •  ${world.feathers}/4 feathers`
    : 'Tip: jump the puddles, slide the beams and the knife, dash the gravy — or hide in the hay.', 640, 450, 17, PALETTE.muted, 'center');
  if (escaped) text(ctx, escapeRating(world), 640, 480, 18, PALETTE.gold, 'center');
  drawButton(ctx, ui, 'restart', 490, 500, 300, 64, 'RUN AGAIN', 'or press R');
}

/** The pause overlay. `muted` is shown so M works — and visibly works —
 * while paused. */
export function drawPaused(ctx, muted = false) {
  ctx.fillStyle = 'rgba(20, 12, 6, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 440, 240, 400, 200, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 440, 240, 400, 200, 16);
  ctx.stroke();
  outlineText(ctx, 'PAUSED', 640, 320, 72, '#fff8ec', 'center');
  text(ctx, 'Press P or click to keep running.', 640, 368, 22, PALETTE.muted, 'center');
  text(ctx, 'SPACE jump  •  DOWN slide  •  SHIFT dash  •  M sound', 640, 398, 16, PALETTE.muted, 'center');
  text(ctx, muted ? 'SOUND OFF  [M] — press M to turn sound on' : 'SOUND ON  [M] — press M to mute', 640, 426, 16, PALETTE.gold, 'center');
}

/** The kitchen-door rest stop: a low wooden pallet with a warm glow and
 * a little REST sign, so the breather reads at a glance. Drawn before
 * the pickups, so the pie sits on top of the pallet. */
function drawRestStop(ctx, world, time) {
  const stop = world.restStop;
  if (!stop) return;
  const x = stop.x;
  const w = stop.width;
  const top = FIELD.groundY - 14;
  // Warm pool of light.
  const glow = ctx.createRadialGradient(x + w / 2, top, 10, x + w / 2, top, 150);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.30)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 80, top - 140, w + 160, 160);
  // Wooden pallet.
  ctx.fillStyle = '#8a5a30';
  roundRect(ctx, x, top, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#a5713d';
  ctx.fillRect(x, top, w, 4);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 2;
  for (let px = x + 24; px < x + w; px += 34) {
    ctx.beginPath();
    ctx.moveTo(px, top + 2);
    ctx.lineTo(px, top + 12);
    ctx.stroke();
  }
  // Little REST sign on a post at the pallet's left end.
  ctx.fillStyle = '#5d3a1e';
  ctx.fillRect(x + 8, top - 52, 5, 52);
  ctx.fillStyle = '#3a2410';
  roundRect(ctx, x - 6, top - 88, 92, 38, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 217, 74, 0.7)';
  ctx.lineWidth = 2;
  roundRect(ctx, x - 6, top - 88, 92, 38, 8);
  ctx.stroke();
  text(ctx, 'REST', x + 40, top - 62, 20, PALETTE.gold, 'center', '900');
}

/** Draw one frame of the world: scenery, actors, HUD. */
export function drawWorld(ctx, world, time) {
  ctx.save();
  if (world.shake > 0) {
    // Deterministic shake (a function of time, not Math.random) so the
    // screenshot scenes are repeatable.
    ctx.translate(Math.sin(time * 97) * world.shake * 9, Math.cos(time * 89) * world.shake * 6);
  }
  drawBackground(ctx, world, time);
  drawRestStop(ctx, world, time);
  for (const pickup of world.pickups) drawPickup(ctx, pickup, time);
  for (const obstacle of world.obstacles) {
    // Soft contact shadow for ground obstacles.
    if (['hay', 'fence', 'pumpkin', 'pot', 'rollingpin', 'puddle'].includes(obstacle.kind)) {
      ctx.fillStyle = 'rgba(30, 15, 5, 0.22)';
      ellipse(ctx, obstacle.x + obstacle.width / 2, FIELD.groundY + 3, obstacle.width * 0.48, 6);
    }
    drawObstacle(ctx, obstacle, world, time);
  }
  // Ground shadows for the farmer and the turkey, shrinking as they rise.
  const farmerAir = 0;
  groundShadow(ctx, world.farmer.displayX + 44, FIELD.groundY, 56, farmerAir);
  if (!world.turkey.dead) {
    const airH = FIELD.groundY - (world.turkey.y + world.turkey.displayHeight);
    groundShadow(ctx, world.turkey.x + 43, FIELD.groundY, 62, Math.max(0, airH));
  }
  drawFarmer(ctx, world.farmer, world, time);
  if (world.decoyActive) {
    // The thrown acorn, lying on the ground where the farmer is
    // sniffing it: ripples, a sparkle and a DECOY tag, so the throw
    // reads even in a still frame.
    const dx = world.decoyActive.x;
    const dy = FIELD.groundY - 8;
    const ripple = (time * 1.5) % 1;
    ctx.strokeStyle = `rgba(201, 143, 46, ${0.7 * (1 - ripple)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(dx, dy + 6, 12 + ripple * 26, 4 + ripple * 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(dx, dy - 8, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c98f2e';
    ellipse(ctx, dx, dy, 9, 11);
    ctx.fillStyle = '#e8b06a';
    ellipse(ctx, dx - 3, dy - 2, 3, 5);
    outlineText(ctx, 'DECOY', dx, dy - 32, 16, '#ffd94a', 'center');
  }
  if (!world.turkey.dead && !world.hiding) drawTurkey(ctx, world.turkey, time, world.farmer.distanceToTurkey < 200);
  if (world.hiding) {
    // The turkey, tucked into the hay: tail feathers peeking out of the
    // bale and a HIDDEN badge, so the hideout reads at a glance.
    const hx = world.turkey.x + 43;
    const hy = FIELD.groundY - 56;
    ctx.fillStyle = PALETTE.tail[0];
    ellipse(ctx, hx - 16, hy + 4, 7, 16);
    ctx.fillStyle = PALETTE.tail[1];
    ellipse(ctx, hx, hy - 2, 7, 18);
    ctx.fillStyle = PALETTE.tail[2];
    ellipse(ctx, hx + 16, hy + 4, 7, 16);
    outlineText(ctx, 'HIDDEN!', hx, hy - 28, 22, '#8be28b', 'center');
  } else if (!world.over && haystackHideoutReady(world)) {
    // A haystack to hide in, right beside the turkey.
    outlineText(ctx, 'HIDE IN THE HAY — DOWN', world.turkey.x + 43, world.turkey.y - 34, 18, '#8be28b', 'center');
  } else if (!world.over && decoyReady(world)) {
    // A carried acorn, ready to throw itself when the farmer closes in.
    const ax = world.turkey.x + 43;
    const ay = world.turkey.y - 34;
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(ax - 62, ay - 4, 7, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c98f2e';
    ellipse(ctx, ax - 62, ay + 2, 6, 8);
    outlineText(ctx, 'ACORN READY', ax + 8, ay, 16, '#e8b06a', 'center');
  }
  for (const particle of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.angle);
    ctx.fillStyle = particle.color;
    ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size / 2);
    ctx.restore();
  }
  for (const floater of world.floaters) {
    if (world.over) break;
    ctx.globalAlpha = Math.max(0, floater.life);
    text(ctx, floater.text, floater.x, floater.y, 20, floater.color, 'center', '900');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
