import type { ReactNode } from "react";

/** Server-only: renders an already-built React tree as static HTML. */
export default function Render({ el }: { el: ReactNode }) {
  return <>{el}</>;
}
