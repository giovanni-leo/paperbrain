import { useEffect, useRef, useState } from "react";
import type { Credentials } from "../lib/types";

export function Thumbnail({
  url,
  creds,
  alt,
  fallback,
}: {
  url: string;
  creds: Credentials;
  alt: string;
  fallback: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    fetch(url, { headers: { Authorization: "Basic " + btoa(`${creds.username}:${creds.password}`) } })
      .then((r) => {
        if (!r.ok) throw new Error("no thumbnail");
        return r.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        // leave src null; the fallback icon stays
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visible, url, creds]);

  return (
    <div className="doc-thumb" ref={ref}>
      {src ? <img src={src} alt={alt} /> : fallback}
    </div>
  );
}
