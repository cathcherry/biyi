// Mandarin audio through the browser's built-in speech synthesis (local, free, offline on most systems).

let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();

function refresh() {
  if (typeof speechSynthesis === 'undefined') return;
  voices = speechSynthesis.getVoices().filter((v) => /^zh|cmn/i.test(v.lang));
  listeners.forEach((f) => f());
}
if (typeof speechSynthesis !== 'undefined') {
  refresh();
  speechSynthesis.addEventListener?.('voiceschanged', refresh);
}

export function ttsAvailable(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

export function chineseVoices(): SpeechSynthesisVoice[] {
  return voices;
}

export function onVoices(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

function pickVoice(preferred?: string): SpeechSynthesisVoice | undefined {
  if (preferred) {
    const v = voices.find((x) => x.voiceURI === preferred);
    if (v) return v;
  }
  return voices.find((v) => /zh[-_]CN/i.test(v.lang)) || voices.find((v) => /cmn/i.test(v.lang)) || voices[0];
}

export function speak(text: string, opts: { rate?: number; voice?: string; onEnd?: () => void } = {}): boolean {
  if (!ttsAvailable()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  const v = pickVoice(opts.voice);
  if (v) u.voice = v;
  u.rate = opts.rate ?? 0.85;
  if (opts.onEnd) u.onend = opts.onEnd;
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (ttsAvailable()) speechSynthesis.cancel();
}
