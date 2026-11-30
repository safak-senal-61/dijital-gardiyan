import React, { memo } from 'react';

type Props = { width: number; height: number; opacity?: number; seed?: number };

/**
 * Platforma özel iki uygulama vardır:
 *  - `GrainOverlay.native.tsx` → Skia gürültü gölgelendiricisi
 *  - `GrainOverlay.web.tsx`    → boş bileşen (doku SVG ile çizilir)
 *
 * Bu dosya yalnızca tip çözümlemesi ve platform dışı kullanım içindir.
 */
function GrainOverlayImpl(_props: Props) {
  return null;
}

export const GrainOverlay = memo(GrainOverlayImpl);
