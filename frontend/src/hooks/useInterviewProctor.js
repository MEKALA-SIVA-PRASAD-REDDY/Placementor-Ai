import { useCallback, useEffect, useRef, useState } from 'react';

const FRAME_W = 96;
const FRAME_H = 72;
const ANALYSIS_INTERVAL_MS = 250;
const AWAY_CONSECUTIVE_TICKS = 5; // ~1.25s continuous away-from-camera before alert
const ALERT_GRACE_MS = 2500;

function playAlertTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [680, 540].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.06, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.13);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore audio context restrictions.
  }
}

/**
 * Lightweight, zero-dependency YCbCr skin-chrominance + eye-band symmetry analyzer.
 * Runs on a 96x72 canvas in < 0.5ms per tick with zero per-frame allocations.
 */
function analyzeFrameWithCV(imageData, baseline) {
  const data = imageData.data;
  const totalPixels = FRAME_W * FRAME_H;

  let sumY = 0;
  let sumY2 = 0;
  let skinCount = 0;
  let sumX = 0;
  let sumYPos = 0;
  let minX = FRAME_W;
  let maxX = 0;
  let minY = FRAME_H;
  let maxY = 0;
  let skinYSum = 0;

  for (let y = 0; y < FRAME_H; y += 1) {
    const rowOffset = y * FRAME_W;
    for (let x = 0; x < FRAME_W; x += 1) {
      const idx = (rowOffset + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sumY += luma;
      sumY2 += luma * luma;

      if (luma > 36) {
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (cb >= 77 && cb <= 128 && cr >= 132 && cr <= 176) {
          skinCount += 1;
          sumX += x;
          sumYPos += y;
          skinYSum += luma;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  const meanY = sumY / totalPixels;
  const varY = sumY2 / totalPixels - meanY * meanY;
  if (meanY < 16 || varY < 45) {
    return {
      ok: false,
      reason: 'Camera appears covered or too dark',
      canCalibrate: false,
    };
  }

  const skinRatio = skinCount / totalPixels;
  if (skinRatio < 0.022 || maxX <= minX || maxY <= minY) {
    return {
      ok: false,
      reason: 'Student is not visible in front of the camera',
      canCalibrate: false,
    };
  }

  const cx = sumX / (skinCount * FRAME_W);
  const cy = sumYPos / (skinCount * FRAME_H);
  const boxW = (maxX - minX) / FRAME_W;
  const boxH = maxY - minY;
  const meanFaceY = skinYSum / skinCount;

  // Measure horizontal dark-feature (eye/brow) symmetry inside upper face band
  const eyeTop = Math.max(0, Math.floor(minY + boxH * 0.18));
  const eyeBottom = Math.min(FRAME_H - 1, Math.ceil(minY + boxH * 0.52));
  const centerPxX = cx * FRAME_W;
  const darkThreshold = meanFaceY * 0.72;
  let leftDark = 0;
  let rightDark = 0;

  for (let y = eyeTop; y <= eyeBottom; y += 1) {
    const rowOffset = y * FRAME_W;
    for (let x = minX; x <= maxX; x += 1) {
      const idx = (rowOffset + x) * 4;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (luma < darkThreshold) {
        if (x < centerPxX) leftDark += 1;
        else rightDark += 1;
      }
    }
  }

  const eyeAsym = (leftDark - rightDark) / (leftDark + rightDark + 6);
  const centered = cx >= 0.22 && cx <= 0.78 && cy >= 0.14 && cy <= 0.78;

  if (!centered) {
    return {
      ok: false,
      reason: 'Student is seeing away from camera',
      canCalibrate: false,
    };
  }

  if (baseline) {
    if (Math.abs(cx - baseline.cx) > 0.18) {
      return {
        ok: false,
        reason: 'Student is seeing away from camera',
        canCalibrate: false,
      };
    }
    if (cy - baseline.cy > 0.15 || baseline.cy - cy > 0.16) {
      return {
        ok: false,
        reason: 'Student is looking down or away from the screen',
        canCalibrate: false,
      };
    }
    if (boxW < baseline.boxW * 0.62 || Math.abs(eyeAsym) > 0.6) {
      return {
        ok: false,
        reason: 'Student turned head away from camera',
        canCalibrate: false,
      };
    }
  }

  return {
    ok: true,
    canCalibrate: Math.abs(eyeAsym) < 0.35 && boxW > 0.12,
    sample: { cx, cy, boxW },
  };
}

/**
 * Native Shape Detection API path when supported by Chromium browsers.
 */
async function analyzeWithFaceDetector(detector, canvas, baseline) {
  const faces = await detector.detect(canvas);
  if (!faces || faces.length === 0) {
    return {
      ok: false,
      reason: 'Student is seeing away or not visible in camera',
      canCalibrate: false,
    };
  }
  if (faces.length > 1) {
    return {
      ok: false,
      reason: 'Multiple faces detected in camera frame',
      canCalibrate: false,
    };
  }

  const face = faces[0];
  const box = face.boundingBox;
  const cx = (box.x + box.width / 2) / FRAME_W;
  const cy = (box.y + box.height / 2) / FRAME_H;
  const boxW = box.width / FRAME_W;

  if (cx < 0.2 || cx > 0.8 || cy < 0.14 || cy > 0.8) {
    return {
      ok: false,
      reason: 'Student is seeing away from camera',
      canCalibrate: false,
    };
  }

  if (Array.isArray(face.landmarks) && face.landmarks.length >= 2) {
    const eyes = face.landmarks.filter((lm) => lm.type === 'eye');
    const nose = face.landmarks.find((lm) => lm.type === 'nose');
    if (eyes.length >= 2 && nose?.locations?.[0]) {
      const e0 = eyes[0].locations[0];
      const e1 = eyes[1].locations[0];
      const n0 = nose.locations[0];
      if (e0 && e1) {
        const eyeDist = Math.abs(e1.x - e0.x);
        const eyeMidX = (e0.x + e1.x) / 2;
        if (eyeDist > 2) {
          const yawOffset = Math.abs(n0.x - eyeMidX) / eyeDist;
          if (yawOffset > 0.36) {
            return {
              ok: false,
              reason: 'Student turned head away from camera',
              canCalibrate: false,
            };
          }
        }
      }
    }
  }

  if (baseline) {
    if (Math.abs(cx - baseline.cx) > 0.2) {
      return {
        ok: false,
        reason: 'Student is seeing away from camera',
        canCalibrate: false,
      };
    }
    if (cy - baseline.cy > 0.16) {
      return {
        ok: false,
        reason: 'Student is looking down or away from the screen',
        canCalibrate: false,
      };
    }
  }

  return {
    ok: true,
    canCalibrate: true,
    sample: { cx, cy, boxW },
  };
}

export function useInterviewProctor({ active, autoRequest = false } = {}) {
  const [cameraStatus, setCameraStatus] = useState('idle'); // idle | requesting | active | denied | unavailable
  const [cameraError, setCameraError] = useState('');
  const [iframeBlocked, setIframeBlocked] = useState(false);
  const [attentionState, setAttentionState] = useState('idle'); // idle | calibrating | focused | warning
  const [statusNote, setStatusNote] = useState('Camera not started yet');
  const [activeAlert, setActiveAlert] = useState(null);
  const [alertsLog, setAlertsLog] = useState([]);

  const videoElRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const faceDetectorRef = useRef(null);
  const faceDetectorFailedRef = useRef(false);
  const calibrationSamplesRef = useRef([]);
  const baselineRef = useRef(null);
  const awayTicksRef = useRef(0);
  const analyzingRef = useRef(false);
  const graceUntilRef = useRef(0);
  const lastAlertAtRef = useRef(0);

  const attachStream = useCallback((node, stream) => {
    if (!node) return;
    if (stream && node.srcObject !== stream) {
      node.srcObject = stream;
      node.play().catch(() => {});
    } else if (!stream && node.srcObject) {
      node.srcObject = null;
    }
  }, []);

  const setVideoRef = useCallback(
    (node) => {
      videoElRef.current = node;
      attachStream(node, streamRef.current);
    },
    [attachStream],
  );

  const triggerAlert = useCallback((reason) => {
    const now = Date.now();
    if (now < graceUntilRef.current) return;
    if (now - lastAlertAtRef.current < 1800) return;

    lastAlertAtRef.current = now;
    const entry = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      message: 'Student is seeing away from camera',
      reason,
      timestamp: new Date(now).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };

    setAttentionState('warning');
    setStatusNote(reason);
    setActiveAlert(entry);
    setAlertsLog((prev) => [entry, ...prev].slice(0, 25));
    playAlertTone();
  }, []);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
    awayTicksRef.current = 0;
    graceUntilRef.current = Date.now() + ALERT_GRACE_MS;
    setAttentionState(baselineRef.current ? 'focused' : 'calibrating');
    setStatusNote('Focused on camera');
  }, []);

  const recalibrate = useCallback(() => {
    calibrationSamplesRef.current = [];
    baselineRef.current = null;
    awayTicksRef.current = 0;
    setAttentionState('calibrating');
    setStatusNote('Calibrating face position...');
  }, []);

  const resetProctorStats = useCallback(() => {
    setAlertsLog([]);
    setActiveAlert(null);
    awayTicksRef.current = 0;
    graceUntilRef.current = 0;
    lastAlertAtRef.current = 0;
    calibrationSamplesRef.current = [];
    baselineRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setCameraStatus('idle');
    setAttentionState('idle');
    setStatusNote('Camera stopped');
  }, []);

  const requestCamera = useCallback(async () => {
    if (streamRef.current && streamRef.current.active) {
      setCameraStatus('active');
      setCameraError('');
      setIframeBlocked(false);
      return true;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unavailable');
      setIframeBlocked(false);
      setCameraError('Camera access requires HTTPS (or localhost) and a browser with webcam support.');
      return false;
    }

    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const policyAllowsCamera = (() => {
      try {
        const policy = document.featurePolicy || document.permissionsPolicy;
        if (policy && typeof policy.allowsFeature === 'function') {
          return policy.allowsFeature('camera');
        }
      } catch {
        // Ignore unsupported policy API.
      }
      return true;
    })();

    if (inIframe && !policyAllowsCamera) {
      setCameraStatus('denied');
      setIframeBlocked(true);
      setCameraError(
        'This embedded preview frame blocks camera permissions. Open the app in a new tab so your browser can ask to allow the camera.',
      );
      return false;
    }

    try {
      setCameraStatus('requesting');
      setCameraError('');
      setIframeBlocked(false);

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 480 },
            height: { ideal: 360 },
          },
          audio: false,
        });
      } catch (constraintErr) {
        if (
          constraintErr?.name === 'OverconstrainedError' ||
          constraintErr?.name === 'ConstraintNotSatisfiedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }

      streamRef.current = stream;
      attachStream(videoElRef.current, stream);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          streamRef.current = null;
          setCameraStatus('denied');
          setCameraError('Camera stream ended. Allow camera access to continue proctoring.');
          if (active) {
            triggerAlert('Camera was turned off or disconnected');
          }
        };
      }

      calibrationSamplesRef.current = [];
      baselineRef.current = null;
      awayTicksRef.current = 0;
      setCameraStatus('active');
      setAttentionState('calibrating');
      setStatusNote('Calibrating face position...');
      return true;
    } catch (err) {
      const denied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError';
      const notFound =
        err?.name === 'NotFoundError' ||
        err?.name === 'DevicesNotFoundError';

      let blockedByIframe = false;
      if (denied && inIframe) {
        try {
          const perm = await navigator.permissions?.query?.({ name: 'camera' });
          if (!perm || perm.state !== 'denied') {
            blockedByIframe = true;
          }
        } catch {
          blockedByIframe = true;
        }
      }

      setIframeBlocked(blockedByIframe);
      setCameraStatus(denied ? 'denied' : 'unavailable');
      if (blockedByIframe) {
        setCameraError(
          'This embedded preview frame blocks camera prompts. Open the app in a new browser tab to allow your camera.',
        );
      } else if (denied) {
        setCameraError(
          'Camera permission is blocked in your browser. Click the site-settings/camera icon in the address bar, set Camera to Allow, then click Retry Camera.',
        );
      } else if (notFound) {
        setCameraError('No webcam was detected on this device. Connect a camera and click Retry Camera.');
      } else {
        setCameraError('Could not start camera. Ensure no other app is using your webcam and click Retry Camera.');
      }
      return false;
    }
  }, [active, attachStream, triggerAlert]);

  const autoRequestedRef = useRef(false);
  useEffect(() => {
    if (!autoRequest) {
      autoRequestedRef.current = false;
      return;
    }
    if (autoRequestedRef.current) return;
    autoRequestedRef.current = true;
    requestCamera();
  }, [autoRequest, requestCamera]);

  const reportAntiCopyViolation = useCallback(
    (reason) => {
      if (!active) return;
      triggerAlert(reason);
    },
    [active, triggerAlert],
  );

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Tab switch / window focus loss detection during active interview
  useEffect(() => {
    if (!active) return undefined;

    const handleVisibility = () => {
      if (document.hidden) {
        triggerAlert('Student switched browser tab or minimized window');
      }
    };

    const handleBlur = () => {
      triggerAlert('Student clicked outside the interview window');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active, triggerAlert]);

  // Periodic frame analysis when camera is active and interview is running
  useEffect(() => {
    if (!active || cameraStatus !== 'active') return undefined;

    if (!canvasRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = FRAME_W;
      canvas.height = FRAME_H;
      canvasRef.current = canvas;
    }

    if (
      !faceDetectorRef.current &&
      !faceDetectorFailedRef.current &&
      typeof window !== 'undefined' &&
      'FaceDetector' in window
    ) {
      try {
        faceDetectorRef.current = new window.FaceDetector({
          fastMode: true,
          maxDetectedFaces: 2,
        });
      } catch {
        faceDetectorFailedRef.current = true;
      }
    }

    const intervalId = window.setInterval(async () => {
      if (analyzingRef.current || document.hidden) return;
      const video = videoElRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;

      analyzingRef.current = true;
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H);

        let result = null;
        if (faceDetectorRef.current && !faceDetectorFailedRef.current) {
          try {
            result = await analyzeWithFaceDetector(
              faceDetectorRef.current,
              canvas,
              baselineRef.current,
            );
          } catch {
            faceDetectorFailedRef.current = true;
            result = null;
          }
        }

        if (!result) {
          const frame = ctx.getImageData(0, 0, FRAME_W, FRAME_H);
          result = analyzeFrameWithCV(frame, baselineRef.current);
        }

        if (Date.now() < graceUntilRef.current) {
          awayTicksRef.current = 0;
          return;
        }

        if (result.ok) {
          awayTicksRef.current = 0;
          if (!baselineRef.current && result.canCalibrate && result.sample) {
            calibrationSamplesRef.current.push(result.sample);
            if (calibrationSamplesRef.current.length >= 5) {
              const samples = calibrationSamplesRef.current;
              baselineRef.current = {
                cx: samples.reduce((s, item) => s + item.cx, 0) / samples.length,
                cy: samples.reduce((s, item) => s + item.cy, 0) / samples.length,
                boxW: samples.reduce((s, item) => s + item.boxW, 0) / samples.length,
              };
              setAttentionState('focused');
              setStatusNote('Focused on camera');
            } else {
              setAttentionState('calibrating');
              setStatusNote('Calibrating face position...');
            }
          } else {
            setAttentionState('focused');
            setStatusNote('Focused on camera');
          }
        } else {
          awayTicksRef.current += 1;
          setStatusNote(result.reason);
          if (awayTicksRef.current >= AWAY_CONSECUTIVE_TICKS) {
            awayTicksRef.current = 0;
            triggerAlert(result.reason);
          }
        }
      } finally {
        analyzingRef.current = false;
      }
    }, ANALYSIS_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      analyzingRef.current = false;
    };
  }, [active, cameraStatus, triggerAlert]);

  return {
    videoRef: setVideoRef,
    cameraStatus,
    cameraError,
    iframeBlocked,
    attentionState,
    statusNote,
    activeAlert,
    alertsLog,
    warningCount: alertsLog.length,
    requestCamera,
    stopCamera,
    recalibrate,
    dismissAlert,
    resetProctorStats,
    reportAntiCopyViolation,
  };
}
