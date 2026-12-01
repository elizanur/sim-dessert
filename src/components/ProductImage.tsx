"use client";

import { useState } from "react";
import { getFallbackImage, normalizeImageUrl } from "@/lib/types";

interface ProductImageProps {
  src?: string | null;
  category: string;
  alt: string;
  className?: string;
}

export function ProductImage({
  src,
  category,
  alt,
  className = "",
}: ProductImageProps) {
  const fallback = getFallbackImage(category);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = normalizeImageUrl(src);
  const resolvedSrc = cleanSrc && failedSrc !== cleanSrc ? cleanSrc : fallback;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (cleanSrc && failedSrc !== cleanSrc) {
          setFailedSrc(cleanSrc);
        }
      }}
      className={className}
    />
  );
}
