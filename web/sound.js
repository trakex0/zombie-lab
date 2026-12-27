(() => {
  'use strict';

  // Start and length in seconds inside the gapless Sound effects bank.
  const cues = {
    basic: [0.07, 0.28],
    buck: [0.43, 0.865],
    rail: [1.375, 0.415],
    twin: [1.87, 0.455],
    tap: [2.405, 0.22],
    bought: [2.705, 0.335],
    moved: [3.12, 0.37],
    merged: [3.57, 0.96],
    rerolled: [4.61, 0.86],
    lift: [5.55, 2.52],
    gate: [8.15, 0.745],
    alarm: [8.975, 0.65],
    monster: [9.705, 1.45],
    pop: [11.235, 0.495],
    cleared: [11.81, 1.525],
    defeat: [13.415, 1.65],
    victory: [15.145, 2.995],
    pulse: [18.22, 2.2]
  };
  const volumes = {
    basic: 0.2,
    buck: 0.29,
    rail: 0.29,
    twin: 0.35,
    tap: 0.21,
    bought: 0.45,
    moved: 0.33,
    merged: 0.29,
    rerolled: 0.6,
    lift: 0.45,
    gate: 0.32,
    alarm: 0.21,
    monster: 0.32,
    pop: 0.15,
    cleared: 0.35,
    victory: 0.45,
    defeat: 0.43,
    pulse: 0.42
  };
  const guns = ['basic', 'buck', 'rail', 'twin'];
  const muteKey = 'zombie-labaratory-muted'; // Preserve existing device settings.
  const key = (name) => 'zl-volume-' + name;
  function read(name, fallback) {
    try {
      return localStorage.getItem(name) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function save(name, value) {
    try {
      localStorage.setItem(name, String(value));
    } catch {
      /* Session-only settings. */
    }
  }

  function volume(name, fallback) {
    const value = Number(read(key(name), fallback));
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : fallback;
  }

  class Sound {
    constructor() {
      this.muted = read(muteKey, 'false') === 'true';
      this.music = volume('music', 35);
      this.effects = volume('effects', 80);
      this.last = new Map();
      this.playing = new Set();
      this.tracks = new Map();
      this.mode = 'menu';
      this.paused = false;
    }

    async load(name) {
      const file = await fetch('assets/' + name + '.mp3');
      if (!file.ok) throw new Error('Missing audio ' + name);
      return this.ctx.decodeAudioData(await file.arrayBuffer());
    }

    async loadTrack(name) {
      const buffer = await this.load(name);
      const source = this.ctx.createBufferSource();
      const fader = this.ctx.createGain();
      fader.gain.value = 0;
      source.buffer = buffer;
      source.loop = true;
      source.connect(fader).connect(this.musicBus);
      this.tracks.set(name, fader);
      source.start();
      this.mix();
    }

    unlock() {
      if (this.muted || document.hidden) return;
      try {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!this.ctx && Context) {
          this.ctx = new Context();
          this.fxBus = this.ctx.createGain();
          this.musicBus = this.ctx.createGain();
          const limiter = this.ctx.createDynamicsCompressor();
          limiter.threshold.value = -12;
          limiter.ratio.value = 6;
          limiter.knee.value = 8;
          limiter.attack.value = 0.003;
          limiter.release.value = 0.13;
          this.fxBus.connect(limiter);
          this.musicBus.connect(limiter);
          limiter.connect(this.ctx.destination);
          this.mix();
          this.load('sfx')
            .then((bank) => {
              this.bank = bank;
              const pending = this.pending;
              this.pending = null;
              if (pending && performance.now() - pending.time < 350) this.play(pending.name, pending.params);
            })
            .catch(() => {
              this.pending = null;
            });
          // Keep the two loops independent so a late download cannot reset a wave.
          for (const track of ['forest', 'horde']) this.loadTrack(track).catch(() => {});
        }
        if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      } catch {
        /* Keep the game available on browsers without Web Audio. */
      }
    }

    setVolume(channel, value) {
      this[channel] = value;
      save(key(channel), value);
      this.mix();
    }

    mix() {
      if (!this.ctx) return;
      const time = this.ctx.currentTime;
      const ambient = this.paused
        ? 0.14
        : this.mode === 'battle'
          ? 0.8
          : this.mode === 'victory' || this.mode === 'defeat'
            ? 0.12
            : 0.6;
      this.fxBus.gain.setTargetAtTime(this.effects / 100, time, 0.018);
      this.musicBus.gain.setTargetAtTime((this.music / 100) * ambient, time, 0.15);
      const current = this.mode === 'battle' ? 'horde' : 'forest';
      for (const [name, fader] of this.tracks) {
        const audible = name === current || !this.tracks.has(current);
        fader.gain.setTargetAtTime(audible ? 1 : 0, time, 0.28);
      }
    }

    quiet() {
      for (const voice of this.playing) voice.stop();
      this.playing.clear();
      this.pending = null;
      this.ctx?.suspend().catch(() => {});
    }

    toggle() {
      this.muted = !this.muted;
      save(muteKey, this.muted);
      if (this.muted) this.quiet();
      else this.unlock();
    }

    play(name, { x, pitch = 1, gain = 1, after = 0, gap = 0 } = {}) {
      if (this.muted || !this.effects || document.hidden || !cues[name]) return;
      if (!this.bank) {
        // A quick first tap can finish while the effects bank is decoding.
        if (name === 'tap' || name === 'lift') {
          this.pending = { name, time: performance.now(), params: { x, pitch, gain, after, gap } };
        }
        return;
      }
      const now = this.ctx.currentTime;
      if (now - (this.last.get(name) ?? -Infinity) < gap) return;
      this.last.set(name, now);
      const voice = this.ctx.createBufferSource();
      voice.buffer = this.bank;
      voice.playbackRate.value = pitch;
      const output = this.ctx.createGain();
      output.gain.value = volumes[name] * gain;
      voice.connect(output);
      if (x != null && this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = (x / ZL.WORLD.w - 0.5) * 1.32;
        output.connect(pan).connect(this.fxBus);
      } else output.connect(this.fxBus);
      if (name === 'lift') this.lift = { voice, output };
      voice.onended = () => {
        if (voice === this.lift?.voice) this.lift = null;
        this.playing.delete(voice);
      };
      this.playing.add(voice);
      const [start, length] = cues[name];
      voice.start(now + after, start, length);
    }

    stopLift() {
      if (this.pending?.name === 'lift') this.pending = null;
      if (!this.lift) return;
      const t = this.ctx.currentTime;
      this.lift.output.gain.setTargetAtTime(0, t, 0.015);
      this.lift = null;
    }

    cue(kind, data = {}) {
      if (kind === 'shot') {
        const name = guns[data.type];
        const pitch = 0.95 + Math.random() * 0.1;
        this.play(name, { x: data.x, pitch: name === 'rail' ? pitch * 0.72 : pitch, gap: 0.048 });
        if (name === 'rail') this.play('basic', { x: data.x, pitch: 0.53, gain: 0.4, after: 0.092 });
      } else if (kind === 'marked') {
        this.play('tap', { x: data.x, pitch: data.active ? 1.33 : 0.87 });
        if (data.active) this.play('tap', { x: data.x, pitch: 1.75, after: 0.092, gain: 0.72 });
      } else if (kind === 'killed') this.play('pop', { x: data.enemy.x, pitch: 0.85 + Math.random() * 0.36, gap: 0.14 });
      else if (kind === 'gate-hit') this.play('gate', { x: data.x, pitch: 0.88 + Math.random() * 0.22, gap: 0.22 });
      else if (kind === 'battle' || kind === 'next-group') {
        this.play('alarm', { pitch: kind === 'battle' ? 0.94 : 1.15 });
      } else if (kind === 'sold') this.play('bought', { pitch: 0.7 });
      else if (kind === 'unlocked' || kind === 'repaired') {
        this.play('moved', { pitch: 0.7 });
        this.play('moved', { after: 0.14, pitch: 1.07 });
      } else if (kind === 'error') this.play('alarm', { pitch: 0.69, gain: 0.72 });
      else this.play(kind);
    }
  }
  ZL.Sound = Sound;
})();
