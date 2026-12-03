// Sound from nothing but oscillators and filtered noise: a two-oscillator
// engine note that follows the player's speed, short beeps for the
// countdown, a chime when a lap lands, a little arpeggio at the finish, a
// tyre-skid hiss while the car slides, and a rising whoosh when a boost
// fires. Browsers only let sound start after a gesture, so the engine
// unlocks on the first key or click, and M mutes everything.

let context = null;
let engineOsc = null;
let engineOsc2 = null;
let engineGain = null;
let skidGain = null;
let muted = false;

export function unlockAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  try {
    context = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = context.createOscillator();
    engineOsc2 = context.createOscillator();
    engineGain = context.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc2.type = 'square';
    engineOsc.frequency.value = 60;
    engineOsc2.frequency.value = 30;
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain2 = context.createGain();
    gain2.gain.value = 0.4;
    engineOsc.connect(filter);
    engineOsc2.connect(gain2).connect(filter);
    filter.connect(engineGain).connect(context.destination);
    engineOsc.start();
    engineOsc2.start();
    // Skid hiss: a looping noise buffer through a bandpass, silent until a slide.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.8;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    noise.connect(band).connect(skidGain).connect(context.destination);
    noise.start();
  } catch {
    context = null;
  }
}

export function setMuted(value) {
  muted = value;
  if (engineGain && context) engineGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
  if (skidGain && context) skidGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
}

export function isMuted() {
  return muted;
}

/** Call every frame with the player's speed 0..1 and whether the race runs. */
export function engineSound(speedRatio, running) {
  if (!context || !engineOsc || !engineGain) return;
  const target = muted || !running ? 0 : 0.015 + speedRatio * 0.03;
  engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, context.currentTime, 0.08);
  if (engineOsc2) engineOsc2.frequency.setTargetAtTime(28 + speedRatio * 82, context.currentTime, 0.08);
}

/** Call every frame: the skid hiss follows whether the tyres are sliding. */
export function skidSound(sliding) {
  if (!context || !skidGain) return;
  const target = muted || !sliding ? 0 : 0.035;
  skidGain.gain.setTargetAtTime(target, context.currentTime, 0.06);
}

function beep(frequency, seconds, delay = 0, type = 'square', volume = 0.05) {
  if (!context || muted) return;
  const at = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

export function countdownBeep(final) {
  beep(final ? 880 : 440, final ? 0.34 : 0.14);
}

export function lapChime() {
  beep(660, 0.12, 0, 'triangle', 0.06);
  beep(990, 0.2, 0.1, 'triangle', 0.06);
}

export function finishArpeggio() {
  [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.22, i * 0.13, 'triangle', 0.06));
}

/** A rising whoosh when a boost pad or a drift boost fires. */
export function boostSound() {
  if (!context || muted) return;
  const at = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(180, at);
  osc.frequency.exponentialRampToValueAtTime(920, at + 0.45);
  gain.gain.setValueAtTime(0.045, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  osc.connect(gain).connect(context.destination);
  osc.start(at);
  osc.stop(at + 0.5);
}

/** A low thud when the player's car takes a shunt from a rival. */
export function bumpSound() {
  beep(90, 0.12, 0, 'sine', 0.09);
}
