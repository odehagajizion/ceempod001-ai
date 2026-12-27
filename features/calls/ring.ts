/** Two soft tones every three seconds, and the tab's title, while a call comes in. Browsers may keep the sound silent. */
export function startRinging(): () => void {
  const title = document.title;
  document.title = 'Incoming call · Ceempod';
  let context: AudioContext | null = null;
  const ring = () => {
    try {
      context ??= new AudioContext();
      for (const [delay, tone] of [[0, 660], [0.35, 880]] as const) {
        const at = context.currentTime + delay;
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.frequency.value = tone;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.12, at + 0.03);
        gain.gain.linearRampToValueAtTime(0, at + 0.3);
        osc.connect(gain).connect(context.destination);
        osc.start(at);
        osc.stop(at + 0.32);
      }
    } catch { /* no sound: the card on the page is still there */ }
  };
  ring();
  const timer = setInterval(ring, 3000);
  return () => {
    clearInterval(timer);
    void context?.close();
    if (document.title.startsWith('Incoming call')) document.title = title;
  };
}
