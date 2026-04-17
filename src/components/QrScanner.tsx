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

  return (
    <div className="w-full">
      {/* Camera viewport */}
      <div className="relative bg-black rounded-2xl overflow-hidden" style={{ minHeight: isScanning ? 'min(300px, 60vw)' : '0' }}>
        <div id="qr-reader-view" className="w-full" />
        {/* Scan frame overlay */}
        {isScanning && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className={`w-[min(208px,55vw)] h-[min(208px,55vw)] rounded-2xl border-2 ${success ? 'border-green-400 success-flash' : 'border-white/60 scan-pulse'}`}>
              {[
                ['top-0 left-0 rounded-br-none rounded-tl-2xl', 'border-t-2 border-l-2'],
                ['top-0 right-0 rounded-bl-none rounded-tr-2xl', 'border-t-2 border-r-2'],
                ['bottom-0 left-0 rounded-tr-none rounded-bl-2xl', 'border-b-2 border-l-2'],
                ['bottom-0 right-0 rounded-tl-none rounded-br-2xl', 'border-b-2 border-r-2'],
              ].map(([pos, borders], i) => (
                <div key={i} className={`absolute w-6 h-6 ${pos} ${borders} border-admin-accent`} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Status / error */}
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
            className="w-full py-4 bg-gradient-to-r from-admin-accent to-pink-500 text-white rounded-2xl
                       font-semibold shadow-lg hover:shadow-xl transition-all active:scale-[0.98]
                       flex items-center justify-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2" />
              <rect x="7" y="7" width="10" height="10" rx="1" />
            </svg>
            Abrir cámara y escanear
          </button>
        ) : (
          <button
            onClick={stopScanner}
            className="w-full py-3 bg-white/10 border border-white/20 text-white/70 rounded-2xl
                       font-medium transition-all hover:bg-white/15 text-sm"
          >
            Cancelar escaneo
          </button>
        )}
      </div>
    </div>
  );
}
