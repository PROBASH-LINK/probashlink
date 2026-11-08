export type CameraFacing = 'user' | 'environment';

/** A late permission result must never leave the camera running after close/switch. */
export function createCameraSession(mediaDevices: Pick<MediaDevices, 'getUserMedia'>) {
  let generation = 0;
  let active: MediaStream | null = null;
  let disposed = false;
  const stopActive = () => {
    active?.getTracks().forEach(track => track.stop());
    active = null;
  };
  return {
    async open(facing: CameraFacing, deviceId?: string): Promise<MediaStream | null> {
      if (disposed) return null;
      const request = ++generation;
      stopActive();
      const stream = await mediaDevices.getUserMedia({
        audio: false,
        video: {...(deviceId ? {deviceId: {exact: deviceId}} : {facingMode: {ideal: facing}}), width: {ideal: 1920}, height: {ideal: 1080}},
      });
      if (disposed || request !== generation) {
        stream.getTracks().forEach(track => track.stop());
        return null;
      }
      active = stream;
      return stream;
    },
    close() {
      disposed = true;
      generation += 1;
      stopActive();
    },
  };
}

export function cameraErrorMessage(error: unknown) {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access is blocked. Allow camera access in your browser settings, or choose a photo below.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No usable camera was found. Connect a camera or choose a photo below.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera is busy or unavailable. Close other camera apps and try again, or choose a photo.';
  return 'Could not open the camera. Try again or choose a photo from your device.';
}

export function cameraCaptureSize(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Wait for the camera preview before taking a photo.');
  const scale = Math.min(1, 2048 / Math.max(width, height));
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

export function attachmentFileSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.ceil(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}
