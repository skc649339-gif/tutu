import { createCanvas, encode } from './images.js';

// Original synthetic input for the local walkthrough.
export function sample() {
  const canvas = createCanvas(540, 650),
    c = canvas.getContext('2d');
  c.translate(270, 325);
  c.rotate(0.12);
  c.translate(-270, -325);
  function block(x, y, w, h, r, colors) {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  const metal = ['#224b3d', '#438570', '#85b5a1', '#76a893', '#629581', '#305446'];
  block(169, 54, 204, 113, 24, ['#20372e', '#446351', '#1c3b31']);
  block(126, 139, 288, 455, [69, 69, 50, 50], metal);
  block(150, 111, 240, 59, 22, ['#18372d', '#405f52', '#162c27']);
  block(164, 104, 211, 12, 6, ['#a58c62', '#f9e4af', '#b79973']);
  c.strokeStyle = '#213c32';
  c.lineWidth = 24;
  c.beginPath();
  c.roundRect(319, 70, 98, 152, 48);
  c.stroke();
  block(130, 253, 280, 182, 5, ['#ddd5ad', '#fff9de', '#f3edcd', '#c3bd9f']);
  c.fillStyle = '#244435';
  c.textAlign = 'center';
  c.font = 'bold 42px serif';
  c.fillText('FOREST', 270, 355);
  c.font = 'bold 15px sans-serif';
  c.fillText('D A I L Y    •    5 0 0   m l', 270, 392);
  c.beginPath();
  c.ellipse(269, 299, 25, 10, -0.5, 0, 2 * Math.PI);
  c.fill();
  return encode(canvas);
}
