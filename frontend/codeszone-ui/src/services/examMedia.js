// The camera turned on during the system check is handed to the exam page through this object.
export const examCamera = { current: null };

let timer = null;

export const cameraLive = () =>
  Boolean(examCamera.current?.getVideoTracks().some((track) => track.readyState === "live"));

/** Call when a page that uses the camera appears. */
export function holdCamera() {
  clearTimeout(timer);
}

/** Switches the camera off unless another exam page takes it over right away. */
export function releaseCameraSoon(after) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    examCamera.current?.getTracks().forEach((track) => track.stop());
    examCamera.current = null;
    after?.();
  }, 500);
}
