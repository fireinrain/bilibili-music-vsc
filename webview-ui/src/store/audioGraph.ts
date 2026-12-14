let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let boundElement: HTMLAudioElement | null = null;

/**
 * Routes one audio element through a shared AnalyserNode.
 * Must only be called once per element; the element keeps playing through
 * `context.destination`.
 */
export function attachAnalyser(audio: HTMLAudioElement): AnalyserNode | null {
  if (typeof AudioContext === 'undefined') {
    return null;
  }
  if (boundElement === audio) {
    return analyser;
  }
  try {
    context ??= new AudioContext();
    const source = context.createMediaElementSource(audio);
    analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(analyser);
    analyser.connect(context.destination);
    boundElement = audio;
    return analyser;
  } catch {
    analyser = null;
    return null;
  }
}

/** Audio contexts start suspended until a user gesture. */
export function resumeAudioContext(): void {
  if (context && context.state === 'suspended') {
    void context.resume();
  }
}

export function currentAnalyser(): AnalyserNode | null {
  return analyser;
}
