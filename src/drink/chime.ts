const NOTES_HZ = [660, 880];
const APART_S = 0.2;
const LASTS_S = 0.7;

/** Two soft notes. A browser only lets a page make a sound after it has been touched, so call this early. */
export function createChime(): () => void {
  let audio: AudioContext | undefined;
  const allow = () => {
    audio ??= new AudioContext();
    void audio.resume();
  };
  if (typeof AudioContext !== "undefined") addEventListener("pointerdown", allow, { once: true, capture: true });
  return () => {
    if (!audio) return;
    for (const [index, note] of NOTES_HZ.entries()) {
      const at = audio.currentTime + index * APART_S;
      const sound = audio.createOscillator();
      const loudness = audio.createGain();
      sound.frequency.value = note;
      loudness.gain.setValueAtTime(0, at);
      loudness.gain.linearRampToValueAtTime(0.15, at + 0.02);
      loudness.gain.exponentialRampToValueAtTime(0.001, at + LASTS_S);
      sound.connect(loudness).connect(audio.destination);
      sound.start(at);
      sound.stop(at + LASTS_S);
    }
  };
}
