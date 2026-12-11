import { Maximize2, Minimize2 } from 'lucide-react';
import { EditorSidebarPanel } from '@stem86/platform-shared';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import Sk from 'skulpt';

interface TurtleGraphics {
  height?: number;
  reset?: () => void;
  stop?: () => void;
  target?: HTMLElement | string;
  width?: number;
}

type TurtleSkulpt = typeof Sk & {
  TurtleGraphics?: TurtleGraphics;
};

export interface TurtlePreviewHandle {
  prepare: () => void;
  reset: () => void;
}

export const TurtlePreview = forwardRef<TurtlePreviewHandle>(
  function TurtlePreview(_, ref) {
    const targetRef = useRef<HTMLDivElement>(null);
    const [expanded, setExpanded] = useState(false);

    function reset() {
      const runtime = Sk as TurtleSkulpt;
      runtime.TurtleGraphics?.stop?.();
      runtime.TurtleGraphics?.reset?.();
      targetRef.current?.replaceChildren();
    }

    function prepare() {
      const target = targetRef.current;
      if (!target) return;
      const runtime = Sk as TurtleSkulpt;
      runtime.TurtleGraphics?.stop?.();
      runtime.TurtleGraphics?.reset?.();
      target.replaceChildren();
      runtime.TurtleGraphics = {
        ...runtime.TurtleGraphics,
        height: Math.max(240, target.clientHeight),
        target,
        width: Math.max(320, target.clientWidth),
      };
    }

    useImperativeHandle(ref, () => ({ prepare, reset }));

    useEffect(() => {
      function handleKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') setExpanded(false);
      }
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        const runtime = Sk as TurtleSkulpt;
        runtime.TurtleGraphics?.stop?.();
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, []);

    return (
      <EditorSidebarPanel
        actions={(
          <button
            aria-label={expanded ? '退出海龟图全屏' : '全屏显示海龟图'}
            className="turtle-fullscreen"
            onClick={() => setExpanded((value) => !value)}
            title={expanded ? '退出海龟图全屏' : '全屏显示海龟图'}
            type="button"
          >
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        )}
        className={`turtle-panel${expanded ? ' is-expanded' : ''}`}
        title="海龟图"
      >
        <div className="turtle-canvas" ref={targetRef} />
      </EditorSidebarPanel>
    );
  },
);
