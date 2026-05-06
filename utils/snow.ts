import { SnowParticle } from '../types';

export const createSnowflake = (width: number, height: number): SnowParticle => {
  return {
    x: Math.random() * width,
    y: Math.random() * height * -1, // Start above screen
    radius: Math.random() * 3 + 1,
    speedY: Math.random() * 1 + 0.5,
    speedX: (Math.random() - 0.5) * 0.5,
    opacity: Math.random() * 0.5 + 0.3,
  };
};

export const updateSnowflakes = (
  particles: SnowParticle[],
  width: number,
  height: number,
  active: boolean
): SnowParticle[] => {
  // If not active (hand is present), slowly reduce particle count or let them fall off
  // But for this effect, let's keep simulating them but maybe fade them or stop spawning new ones
  
  const updated = particles.map((p) => ({
    ...p,
    x: p.x + p.speedX,
    y: p.y + p.speedY,
  })).filter((p) => p.y < height + 10); // Remove if off screen

  // Spawn new ones if active and count is low
  if (active && updated.length < 150) {
    if (Math.random() > 0.1) { // 90% chance to spawn frame
        updated.push(createSnowflake(width, height));
    }
  }

  return updated;
};

export const drawSnow = (ctx: CanvasRenderingContext2D, particles: SnowParticle[], width: number, height: number) => {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'white';
  
  particles.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.globalAlpha = p.opacity;
    ctx.fill();
  });
  ctx.globalAlpha = 1.0;
};