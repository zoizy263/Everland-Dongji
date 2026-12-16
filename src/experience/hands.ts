/**
 * 웹캠 손 인식 — 최종 기획 STEP 5
 * - MediaPipe Hand Landmarker(@mediapipe/tasks-vision 1.4, 사용자 승인 2026-12-16)를 쓴다.
 *   WASM과 모델은 /mediapipe/에 직접 두고 CDN을 쓰지 않는다.
 * - 카메라 영상은 이 브라우저 안에서만 분석한다. 전송하거나 저장하지 않는다.
 * - stop()을 부르거나 페이지를 떠나면 카메라 스트림을 끈다.
 */
import type { Landmark } from './gesture';

export interface HandTracker {
  /** 새 영상 프레임이 있으면 랜드마크(손 1개)를, 손이 없으면 null을, 새 프레임이 없으면 undefined를 돌려준다 */
  detect(nowMs: number): Landmark[] | null | undefined;
  stop(): void;
  video: HTMLVideoElement;
}

export class CameraUnavailableError extends Error {}

export async function startHandTracking(video: HTMLVideoElement): Promise<HandTracker> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraUnavailableError('이 브라우저는 카메라를 쓸 수 없습니다.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    throw new CameraUnavailableError(err instanceof Error ? err.name : 'camera-error');
  }
  const stopStream = () => stream.getTracks().forEach((t) => t.stop());
  try {
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    const make = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
    let landmarker: Awaited<ReturnType<typeof make>>;
    try {
      landmarker = await make('GPU');
    } catch {
      landmarker = await make('CPU');
    }

    let lastVideoTime = -1;
    let lastRun = 0;
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      stopStream();
      video.srcObject = null;
      landmarker.close();
      window.removeEventListener('pagehide', stop);
    };
    window.addEventListener('pagehide', stop);

    return {
      video,
      stop,
      detect(nowMs) {
        if (stopped || video.readyState < 2) return undefined;
        // 영상 프레임이 바뀌었고, 마지막 분석에서 30ms 이상 지났을 때만 (렌더링과 프레임 예산을 나눈다)
        if (video.currentTime === lastVideoTime || nowMs - lastRun < 30) return undefined;
        lastVideoTime = video.currentTime;
        lastRun = nowMs;
        const res = landmarker.detectForVideo(video, nowMs);
        return (res.landmarks?.[0] as Landmark[] | undefined) ?? null;
      },
    };
  } catch (err) {
    stopStream();
    throw err;
  }
}
