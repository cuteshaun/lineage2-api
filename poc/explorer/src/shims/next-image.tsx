/** Stand-in for `next/image`: a lazy plain <img> (images are pre-optimized). */
import type { ImgHTMLAttributes } from "react";

type StaticImage = { src: string; width: number; height: number };

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | StaticImage;
  priority?: boolean;
  placeholder?: string;
  blurDataURL?: string;
  fill?: boolean;
  quality?: number;
};

export default function Image({ src, priority: _p, placeholder: _ph, blurDataURL: _b, fill: _f, quality: _q, ...rest }: Props) {
  const isStatic = typeof src !== "string";
  return (
    <img
      src={isStatic ? src.src : src}
      width={isStatic ? src.width : rest.width}
      height={isStatic ? src.height : rest.height}
      loading="lazy"
      decoding="async"
      {...rest}
    />
  );
}
