/** Setting a video element's properties, kept apart so that components only ever ask for it. */

export interface AudioTrackInfo {
  id: string;
  label: string;
  enabled: boolean;
}

/** Only some browsers list a file's sound tracks, so this isn't in the DOM types. */
interface WithAudioTracks {
  audioTracks?: ArrayLike<{ id: string; label: string; language: string; enabled: boolean }>;
}

export function setTime(video: HTMLVideoElement, time: number): void {
  video.currentTime = time;
}

export function setRate(video: HTMLVideoElement, rate: number): void {
  video.playbackRate = rate;
}

export function setSound(video: HTMLVideoElement, volume: number, muted: boolean): void {
  video.muted = muted;
  video.volume = Math.min(1, volume);
}

export function loadFilm(video: HTMLVideoElement, url: string, rate: number): void {
  video.src = url;
  video.playbackRate = rate;
}

/** Stops a video and ends its download, which merely pausing doesn't. */
export function unloadFilm(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export function audioTracksOf(video: HTMLVideoElement): AudioTrackInfo[] {
  const { audioTracks } = video as unknown as WithAudioTracks;
  if (!audioTracks) return [];
  return Array.from(audioTracks).map((track, index) => ({
    id: track.id,
    label: track.label || track.language || `Track ${index + 1}`,
    enabled: track.enabled,
  }));
}

export function chooseAudioTrack(video: HTMLVideoElement, id: string): void {
  const { audioTracks } = video as unknown as WithAudioTracks;
  if (!audioTracks) return;
  for (const track of Array.from(audioTracks)) track.enabled = track.id === id;
}

/**
 * Starts a film that has just loaded. A floating window that's never been clicked isn't allowed to
 * start one by itself, so the film comes back to the main window, which can. Says if it did.
 */
export function startFilm(video: HTMLVideoElement, onCameBack: () => void): void {
  void video.play().catch((error: unknown) => {
    const page = video.ownerDocument.defaultView;
    const { name } = error as { name?: unknown };
    if (name !== 'NotAllowedError' || !page || page === window) return;
    // After the window's own handler has put the video back.
    page.addEventListener(
      'pagehide',
      () => {
        void video.play().catch(() => undefined);
        onCameBack();
      },
      { once: true },
    );
    page.close();
  });
}
