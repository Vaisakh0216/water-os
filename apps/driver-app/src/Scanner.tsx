import { Icon } from "@water-os/ui";
import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n";

/** Matches "C-1001" or "wos:customer:C-1001", the format printed on door QR codes. */
export function codeFromQr(raw: string) {
  const v = raw.trim();
  return v.startsWith("wos:customer:") ? v.slice("wos:customer:".length) : v;
}

interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }

export function Scanner({ expected, onMatch, onClose }: { expected: string; onMatch: () => void; onClose: () => void }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  const [typed, setTyped] = useState("");
  const BD = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  const [cameraOk, setCameraOk] = useState(!!BD);

  const check = (raw: string) => {
    if (codeFromQr(raw).toUpperCase() === expected.toUpperCase()) onMatch();
    else setError(t.scanWrong);
  };

  useEffect(() => {
    if (!BD) return;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let stopped = false;
    const detector = new BD({ formats: ["qr_code"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        stream = s;
        if (stopped || !video.current) return;
        video.current.srcObject = s;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]) check(codes[0].rawValue);
          timer = window.setTimeout(tick, 300);
        };
        void tick();
      })
      .catch(() => setCameraOk(false));
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-20 grid content-start gap-4 bg-surface p-4" role="dialog" aria-modal="true" aria-label={t.scan}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{t.scan}</h2>
        <button className="grid size-11 place-items-center rounded-full border border-rule" aria-label={t.close} onClick={onClose}><Icon name="x" className="size-5" /></button>
      </div>
      {cameraOk ? (
        <video ref={video} playsInline muted className="aspect-square w-full rounded-3xl bg-ink object-cover" />
      ) : (
        <p className="card text-sm">{t.scanNoCamera}</p>
      )}
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); check(typed); }}>
        <label><span className="label">{t.scanType}</span><input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} dir="ltr" placeholder="C-1001" /></label>
        <button className="btn-primary">{t.scanCheck}</button>
      </form>
      {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 font-semibold text-bad">{error}</p>}
    </div>
  );
}
