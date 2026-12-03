// Dust, smoke and boost flames in world space. A car sliding, running wide
// on the dirt or firing a boost leaves a short-lived puff behind it; the
// renderer draws them between the road and the cars, so the race reads as
// fast even in a still frame.

import { PARTICLES } from './config.js';

/** An empty particle list, shared by the race and the renderer. */
export function makeParticles() {
  return [];
}

function push(particles, particle) {
  if (particles.length >= PARTICLES.max) particles.shift();
  particles.push(particle);
}

/** A tan dust puff behind a car on the dirt or at the edge of a slide. */
export function spawnDust(particles, x, y, vx, vy, big = false) {
  push(particles, {
    kind: 'dust',
    x, y,
    vx: vx * 0.25 + (Math.random() - 0.5) * 30,
    vy: vy * 0.25 + (Math.random() - 0.5) * 30,
    life: PARTICLES.dustLife * (0.7 + Math.random() * 0.6),
    age: 0,
    size: big ? 15 + Math.random() * 10 : 8 + Math.random() * 7,
  });
}

/** Grey tyre smoke while a car holds a drift on the asphalt. */
export function spawnSmoke(particles, x, y, vx, vy) {
  push(particles, {
    kind: 'smoke',
    x, y,
    vx: vx * 0.15 + (Math.random() - 0.5) * 24,
    vy: vy * 0.15 + (Math.random() - 0.5) * 24,
    life: PARTICLES.smokeLife * (0.7 + Math.random() * 0.5),
    age: 0,
    size: 7 + Math.random() * 6,
  });
}

/** Orange flame flickers at the exhaust while a boost is live. */
export function spawnBoost(particles, x, y, angle) {
  const back = -30;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  push(particles, {
    kind: 'flame',
    x: x + cos * back + (Math.random() - 0.5) * 8,
    y: y + sin * back + (Math.random() - 0.5) * 8,
    vx: -cos * 120 + (Math.random() - 0.5) * 40,
    vy: -sin * 120 + (Math.random() - 0.5) * 40,
    life: PARTICLES.boostLife * (0.6 + Math.random() * 0.6),
    age: 0,
    size: 6 + Math.random() * 6,
  });
}

/** Age every particle and drop the spent ones. */
export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.4 * dt;
    p.vy *= 1 - 1.4 * dt;
  }
}

/** Draw the particles in world space, after the road and before the cars. */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const f = 1 - p.age / p.life;
    if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(214, 178, 120, ${0.55 * f})`;
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(60, 58, 56, ${0.4 * f})`;
    } else {
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(80 * f)}, 40, ${0.9 * f})`;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
}
