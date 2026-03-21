import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Custom hook to animate elements when they enter the viewport.
 * Uses IntersectionObserver to add 'visible' class to '.reveal' elements.
 */
export function useScrollReveal() {
  const observerRef = useRef<IntersectionObserver | null>(null);

  const observe = useCallback(() => {
    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observerRef.current?.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -20px 0px' }
    );

    const elements = document.querySelectorAll('.reveal:not(.visible)');
    elements.forEach((el) => observerRef.current?.observe(el));
  }, []);

  useEffect(() => {
    // Initial observe + delayed re-check after async data loads
    observe();
    const t1 = setTimeout(observe, 500);
    const t2 = setTimeout(observe, 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      observerRef.current?.disconnect();
    };
  }, [observe]);
}

/**
 * Countdown hook — returns days, hours, minutes, seconds until target date.
 */
export function useCountdown(targetDate: string) {
  const getTimeLeft = useCallback(() => {
    const diff = new Date(targetDate).getTime() - Date.now();
    if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
    return {
      days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
      minutes: Math.floor((diff / (1000 * 60)) % 60),
      seconds: Math.floor((diff / 1000) % 60),
    };
  }, [targetDate]);

  const [timeLeft, setTimeLeft] = useState(getTimeLeft());

  useEffect(() => {
    const timer = setInterval(() => setTimeLeft(getTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, [getTimeLeft]);

  return timeLeft;
}
