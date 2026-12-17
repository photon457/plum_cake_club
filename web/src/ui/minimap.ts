// A small map in the corner, since the close camera cannot see the whole house.
import { isAwake } from '../sim/family';
import { type Game, inCousinsRoom } from '../sim/game';
import { HOUSE_MAP, HEIGHT, WIDTH } from '../sim/grid';

const CELL = 8;

export function createMinimap(canvas: HTMLCanvasElement) {
  canvas.width = WIDTH * CELL;
  canvas.height = HEIGHT * CELL;
  const c = canvas.getContext('2d')!;

  const dot = (x: number, y: number, color: string, r = 3.5) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x * CELL, y * CELL, r, 0, Math.PI * 2);
    c.fill();
  };

  return function draw(g: Game, yaw: number) {
    c.clearRect(0, 0, canvas.width, canvas.height);
    HOUSE_MAP.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        const home = g.hasCake && inCousinsRoom({ x: x + 0.5, y: y + 0.5 });
        c.fillStyle = cell === '#' ? '#d8c9a6' : cell === 'f' ? '#7a5636' : home ? '#2f6b4a' : '#4a2620';
        c.fillRect(x * CELL, y * CELL, CELL, CELL);
      });
    });
    for (const a of g.adults) {
      if (isAwake(a)) {
        c.fillStyle = '#ffd96a55';
        c.beginPath();
        c.moveTo(a.pos.x * CELL, a.pos.y * CELL);
        c.arc(a.pos.x * CELL, a.pos.y * CELL, 5 * CELL, a.facing - 0.87, a.facing + 0.87);
        c.fill();
      }
      dot(a.pos.x, a.pos.y, isAwake(a) ? '#ff5a4a' : '#8a7fa8');
    }
    dot(g.dog.pos.x, g.dog.pos.y, g.dog.barking > 0 ? '#ff5a4a' : '#c98a3c', 3);
    dot(g.kunjumon.pos.x, g.kunjumon.pos.y, '#f0c02c', 2.5);

    // You, as an arrow pointing where the camera looks.
    c.save();
    c.translate(g.player.x * CELL, g.player.y * CELL);
    c.rotate(yaw);
    c.fillStyle = '#5ef2e0';
    c.beginPath();
    c.moveTo(7, 0);
    c.lineTo(-4, 4.5);
    c.lineTo(-4, -4.5);
    c.fill();
    c.restore();
  };
}
