import React, { memo } from 'react';

type Props = { width: number; height: number; opacity?: number; seed?: number };

/**
 * Web'de Skia (CanvasKit) indirilmez; kâğıt grenliği zaten SVG nokta alanıyla
 * çiziliyor (`SketchBackground`). Bu bileşen bilinçli olarak boştur.
 */
function GrainOverlayImpl(_props: Props) {
  return null;
}

export const GrainOverlay = memo(GrainOverlayImpl);
