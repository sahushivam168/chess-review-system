import { useEffect, useRef } from "react";
import { Chessground } from "chessground";
import type { Api as CgApi } from "chessground/api";
import type { DrawShape } from "chessground/draw";
import type { Color, Key } from "chessground/types";

interface Props {
  fen: string;
  orientation?: Color;
  shapes?: DrawShape[];
  lastMove?: [Key, Key];
}

export default function Chessboard({ fen, orientation = "white", shapes, lastMove }: Props): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<CgApi | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    apiRef.current = Chessground(ref.current, {
      fen,
      orientation,
      coordinates: true,
      viewOnly: true,
      drawable: { enabled: true, eraseOnClick: false, shapes: shapes ?? [] },
      lastMove,
    });
    return () => {
      apiRef.current?.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current?.set({
      fen,
      orientation,
      lastMove,
      drawable: { enabled: true, eraseOnClick: false, shapes: shapes ?? [], autoShapes: shapes ?? [] },
    });
  }, [fen, orientation, shapes, lastMove]);

  return <div ref={ref} className="cg-wrap aspect-square w-full max-w-[640px]" />;
}
