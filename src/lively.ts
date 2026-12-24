declare global {
  interface Window {
    livelyPropertyListener?: (name: string, value: unknown) => void;
    livelyWallpaperPlaybackChanged?: (data: string | { IsPaused: boolean }) => void;
  }
}

interface LivelyHandlers {
  onProperty(name: string, value: unknown): void;
  onPause(paused: boolean): void;
}

/** Registers the global functions Lively calls into. */
export function connectLively({ onProperty, onPause }: LivelyHandlers): void {
  window.livelyPropertyListener = onProperty;

  // Lively's own pause hook, enabled by "--pause-event true" in LivelyInfo.json.
  window.livelyWallpaperPlaybackChanged = (data) => {
    const state = typeof data === 'string' ? JSON.parse(data) : data;
    onPause(Boolean(state?.IsPaused));
  };

  // Lively does not send these itself. They let scripts and other hosts pause the canvas.
  window.addEventListener('lively-pause', () => onPause(true));
  window.addEventListener('lively-resume', () => onPause(false));
}
