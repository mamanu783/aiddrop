import { useEffect, useState } from "react";

/** A placeholder shaped like the content, shown only if loading takes longer than 150 ms. */
export function Skeleton({ className = "" }: { className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 150);
    return () => clearTimeout(t);
  }, []);
  return <span aria-hidden className={`inline-block ${show ? "skeleton" : ""} ${className}`} />;
}
