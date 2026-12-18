// A small map in the corner of the floor you are on, since the close camera cannot see the whole house.
import { isAwake } from '../sim/family';
import type { Game } from '../sim/game';
import { COMPOUND_H, COMPOUND_W, OFFSET, PLAYER_START, WIN_RADIUS, cellAt, levelOf } from '../sim/grid';

const CELL = 6;
const COLORS: Record<string, string> = {
  '#': '#d8c9a6', f: '#7a5636', '.': '#4a2620', ',': '#17301d', v: '#6b4a34', s: '#c89a3c', D: '#c89a3c',
  F: '#8a867a', G: '#c89a3c', T: '#2f6b3a', P: '#9a6a45', r: '#9a6a45',
};

export function createMinimap(canvas: HTMLCanvasElement) {
  canvas.width = COMPOUND_W * CELL;
  canvas.height = COMPOUND_H * CELL;
  const c = canvas.getContext('2d')!;

  return function draw(g: Game, yaw: number) {
    const level = levelOf(g.player);
    const shift = level * OFFSET;
    const px = (x: number) => (x - shift) * CELL;
    const dot = (x: number, y: number, color: string, r = 3) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(px(x), y * CELL, r, 0, Math.PI * 2);
      c.fill();
    };
    c.clearRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < COMPOUND_H; y++) {
      for (let x = 0; x < COMPOUND_W; x++) {
        const cell = cellAt(x + shift, y);
        if (cell === 'X') continue;
        c.fillStyle = COLORS[cell] ?? '#000';
        c.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
    // The gate is the goal once you hold the cake.
    if (level === 0) {
      c.strokeStyle = g.hasCake ? '#5ef2a0' : '#ffffff44';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(px(PLAYER_START.x), PLAYER_START.y * CELL, WIN_RADIUS * CELL, 0, Math.PI * 2);
      c.stroke();
    }
    for (const a of g.adults.filter((a) => levelOf(a.pos) === level)) {
      if (isAwake(a)) {
        c.fillStyle = '#ffd96a55';
        c.beginPath();
        c.moveTo(px(a.pos.x), a.pos.y * CELL);
        c.arc(px(a.pos.x), a.pos.y * CELL, 5 * CELL, a.facing - 0.87, a.facing + 0.87);
        c.fill();
      }
      dot(a.pos.x, a.pos.y, isAwake(a) ? '#ff5a4a' : '#8a7fa8');
    }
    if (level === 0) {
      dot(g.dog.pos.x, g.dog.pos.y, g.dog.barking > 0 ? '#ff5a4a' : '#c98a3c', 2.5);
      dot(g.kunjumon.pos.x, g.kunjumon.pos.y, '#f0c02c', 2.2);
    }

    // You, as an arrow pointing where the camera looks.
    c.save();
    c.translate(px(g.player.x), g.player.y * CELL);
    c.rotate(yaw);
    c.fillStyle = '#5ef2e0';
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(-3.5, 4);
    c.lineTo(-3.5, -4);
    c.fill();
    c.restore();
  };
}
