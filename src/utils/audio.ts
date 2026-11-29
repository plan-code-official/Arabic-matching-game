import cardsFlipSound from '../assets/cards.mp3';

type CardAudioListener = (playingCardKey: string | null) => void;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private cardFlipAudio: HTMLAudioElement | null = null;
  private activeCardAudio: HTMLAudioElement | null = null;
  private activeCardAudioKey: string | null = null;
  private activeCardAudioResolve: (() => void) | null = null;
  private cardAudioCache = new Map<string, HTMLAudioElement>();
  private cardAudioListeners = new Set<CardAudioListener>();

  constructor() {}

  private notifyCardAudioListeners() {
    this.cardAudioListeners.forEach((listener) => {
      try {
        listener(this.activeCardAudioKey);
      } catch (err) {
        console.warn('Card audio listener failed', err);
      }
    });
  }

  subscribeCardAudio(listener: CardAudioListener): () => void {
    this.cardAudioListeners.add(listener);
    listener(this.activeCardAudioKey);
    return () => {
      this.cardAudioListeners.delete(listener);
    };
  }

  preloadCardAudio(urls: Array<string | null | undefined>) {
    urls.forEach((rawUrl) => {
      const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      if (!url || this.cardAudioCache.has(url)) return;
      try {
        const el = new Audio();
        el.preload = 'auto';
        el.src = url;
        el.load();
        this.cardAudioCache.set(url, el);
      } catch (err) {
        console.warn('Card audio preload failed', err);
      }
    });
  }

  stopCardAudio() {
    if (this.activeCardAudio) {
      try {
        this.activeCardAudio.onended = null;
        this.activeCardAudio.onerror = null;
        this.activeCardAudio.pause();
        this.activeCardAudio.currentTime = 0;
      } catch {
        // Ignore stop errors
      }
      this.activeCardAudio = null;
    }
    if (this.activeCardAudioResolve) {
      const resolvePrev = this.activeCardAudioResolve;
      this.activeCardAudioResolve = null;
      resolvePrev();
    }
    if (this.activeCardAudioKey !== null) {
      this.activeCardAudioKey = null;
      this.notifyCardAudioListeners();
    }
  }

  playCardAudio(rawUrl?: string | null, cardKey?: string): Promise<void> {
    const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!url || this.isMuted) return Promise.resolve();

    this.stopCardAudio();

    return new Promise((resolve) => {
      try {
        let el = this.cardAudioCache.get(url);
        if (!el) {
          el = new Audio(url);
          el.preload = 'auto';
          this.cardAudioCache.set(url, el);
        }

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (this.activeCardAudio === el) {
            this.activeCardAudio = null;
            this.activeCardAudioKey = null;
            this.activeCardAudioResolve = null;
            this.notifyCardAudioListeners();
          }
          resolve();
        };

        this.activeCardAudio = el;
        this.activeCardAudioKey = cardKey || url;
        this.activeCardAudioResolve = finish;
        this.notifyCardAudioListeners();

        el.currentTime = 0;
        el.onended = finish;
        el.onerror = finish;

        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((error) => {
            console.warn('Card audio playback failed:', error);
            finish();
          });
        }
      } catch (error) {
        console.warn('Card audio playback error:', error);
        this.stopCardAudio();
        resolve();
      }
    });
  }

  private initContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  playClick() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.frequency.setValueAtTime(400, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.1);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch (e) {
      console.warn('Audio click failed', e);
    }
  }

  playCardFlip() {
    if (this.isMuted) return;

    try {
      if (!this.cardFlipAudio) {
        this.cardFlipAudio = new Audio(cardsFlipSound);
      }

      this.cardFlipAudio.currentTime = 0;
      void this.cardFlipAudio.play().catch((error) => {
        console.warn('Card flip sound failed', error);
      });
    } catch (error) {
      console.warn('Card flip sound failed', error);
    }
  }

  playSuccess() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;
      
      // Play a nice happy minor/major third chord sequence
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.01, start + duration);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(523.25, now, 0.15); // C5
      playTone(659.25, now + 0.1, 0.15); // E5
      playTone(783.99, now + 0.2, 0.3); // G5
    } catch (e) {
      console.warn('Audio success failed', e);
    }
  }

  playFailure() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.3);
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      console.warn('Audio failure failed', e);
    }
  }

  playWinFanfare() {
    if (this.isMuted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;
      
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.01, start + duration);
        osc.start(start);
        osc.stop(start + duration);
      };

      const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50]; // C arpeggio
      notes.forEach((freq, idx) => {
        playTone(freq, now + idx * 0.12, 0.4);
      });
    } catch (e) {
      console.warn('Audio win failed', e);
    }
  }

  speakArabic(_word: string) {
    // Disabled: text-to-speech / voice speech by AI removed
  }
}

export const audio = new AudioEngine();
