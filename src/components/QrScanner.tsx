import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { extractTokenFromUrl } from '../lib/qr';

interface QrScannerProps {
  onScanSuccess: (token: string) => void;
  autoStart?: boolean;
}

export default function QrScanner({ onScanSuccess, autoStart = false }: QrScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const startScanner = async () => {
    if (scannerRef.current) return;
    setError(null);
    try {
      const scanner = new Html5Qrcode('qr-reader-view');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 15, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const token = extractTokenFromUrl(decodedText);
          if (token) {
            setSuccess(true);
            scanner.stop().catch(() => {});
            scannerRef.current = null;
            setIsScanning(false);
            setTimeout(() => setSuccess(false), 800);
            onScanSuccess(token);
          }
        },
        () => { /* ignore frame errors */ }
      );
      setIsScanning(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo acceder a la cámara';
      setError(msg);
      scannerRef.current = null;
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); } catch { /* ignore */ }
      scannerRef.current = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    if (autoStart) {
      const t = setTimeout(() => startScanner(), 200);
      return () => { clearTimeout(t); stopScanner(); };
    }
    return () => { stopScanner(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const dotColor = success ? 'bg-green-400' : 'bg-primary-fixed-dim';
  const dotGlow = success ? '0 0 8px rgba(74,222,128,0.8)' : '0 0 8px rgba(184,169,255,0.8)';
  const cornerColor = success ? 'border-green-400' : 'border-primary-fixed-dim';

  return (
    <div className="w-full">
      {/* Glass console viewport */}
      <div className="relative aspect-[3/4] md:aspect-square rounded-3xl p-4 bg-surface-container/60 backdrop-blur-xl border border-outline-variant/15 shadow-[0_12px_40px_rgba(0,0,0,0.4)] isolate">
        {/* Inner camera frame */}
        <div className="relative w-full h-full rounded-2xl overflow-hidden bg-black/80">
          <div id="qr-reader-view" className="absolute inset-0 w-full h-full" />
          {/* Vignette overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'radial-gradient(circle, transparent 40%, rgba(11, 19, 38, 0.8) 100%)' }}
          />
          {/* Targeting reticle */}
          {isScanning && (
            <div className="absolute inset-8 md:inset-12 flex items-center justify-center pointer-events-none">
              <div className="relative w-full max-w-[280px] aspect-square border border-white/20 rounded-xl">
                <div className={`absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 rounded-tl-xl ${cornerColor}`} />
                <div className={`absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 rounded-tr-xl ${cornerColor}`} />
                <div className={`absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 rounded-bl-xl ${cornerColor}`} />
                <div className={`absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 rounded-br-xl ${cornerColor}`} />
                {/* Scan line */}
                {!success && (
                  <div
                    className="absolute left-0 right-0 h-0.5 scan-line"
                    style={{
                      background: 'linear-gradient(to right, transparent, #B8A9FF, transparent)',
                      boxShadow: '0 0 15px 3px rgba(184,169,255,0.6)',
                    }}
                  />
                )}
              </div>
            </div>
          )}
          {/* Status pill */}
          {isScanning && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-black/50 backdrop-blur-md px-5 py-2 rounded-full border border-white/10 flex items-center gap-2 pointer-events-none">
              <span className={`w-2 h-2 rounded-full ${dotColor}`} style={{ boxShadow: dotGlow }} />
              <span className="font-label text-xs text-white tracking-widest uppercase">
                {success ? 'Leído' : 'Escaneando...'}
              </span>
            </div>
          )}
          {/* Closed state */}
          {!isScanning && !error && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <span className="material-symbols-outlined text-white/30 text-5xl mb-2">qr_code_scanner</span>
                <p className="text-white/50 text-sm">Cámara apagada</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm text-center">
          {error}
        </div>
      )}

      {/* Controls */}
      <div className="mt-4 flex justify-center">
        {!isScanning ? (
          <button
            onClick={startScanner}
            className="w-full py-4 bg-gradient-to-r from-primary to-primary-container text-on-primary rounded-2xl
                       font-semibold shadow-lg hover:shadow-xl transition-all active:scale-[0.98]
                       flex items-center justify-center gap-2 min-h-[52px]"
          >
            <span className="material-symbols-outlined">qr_code_scanner</span>
            Abrir cámara y escanear
          </button>
        ) : (
          <button
            onClick={stopScanner}
            className="w-full py-3 bg-surface-container-highest border border-outline-variant/20 text-on-surface-variant rounded-2xl
                       font-medium transition-all hover:bg-surface-bright text-sm min-h-[44px]"
          >
            Cancelar escaneo
          </button>
        )}
      </div>
    </div>
  );
}
