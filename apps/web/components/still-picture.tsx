import type { CSSProperties } from 'react';

type StillPictureProps = {
  avif: string;
  webp: string;
  src: string;
  sizes: string;
  width: number;
  height: number;
  style?: CSSProperties;
};

/** LCP still. AVIF, then WebP, then a small fallback. Never lazy. */
export function StillPicture({ avif, webp, src, sizes, width, height, style }: StillPictureProps) {
  return (
    <picture>
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      <source type="image/webp" srcSet={webp} sizes={sizes} />
      {/* Pre-sized stills. next/image would recompress the sculpture. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={width}
        height={height}
        fetchPriority="high"
        decoding="async"
        style={style}
      />
    </picture>
  );
}

type PreloadStillProps = {
  srcSet: string;
  sizes: string;
};

/** Same candidate the picture will request, so the preload is not a second file. */
export function PreloadStill({ srcSet, sizes }: PreloadStillProps) {
  return (
    <link
      rel="preload"
      as="image"
      type="image/avif"
      imageSrcSet={srcSet}
      imageSizes={sizes}
      fetchPriority="high"
    />
  );
}
