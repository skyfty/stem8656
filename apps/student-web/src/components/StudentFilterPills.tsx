import { useRef, useState } from 'react';

export interface StudentFilterPillOption {
  label: string;
  value: string;
}

export function StudentFilterPills({
  onChange,
  options,
  value,
}: {
  onChange: (value: string) => void;
  options: StudentFilterPillOption[];
  value: string;
}) {
  const pillsRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    pointerId: 0,
    scrollLeft: 0,
    startX: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  function finishDrag(pointerId: number, cancelled = false) {
    const container = pillsRef.current;
    const dragState = dragStateRef.current;
    if (!dragState.active || dragState.pointerId !== pointerId) return;

    suppressClickRef.current = !cancelled && dragState.moved;
    if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    dragState.active = false;
    setIsDragging(false);
    if (container?.hasPointerCapture(pointerId)) {
      container.releasePointerCapture(pointerId);
    }
  }

  return (
    <div
      className={`student-filter-pills${isDragging ? ' is-dragging' : ''}`}
      onClickCapture={(event) => {
        if (!suppressClickRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClickRef.current = false;
      }}
      onPointerCancel={(event) => finishDrag(event.pointerId, true)}
      onPointerDown={(event) => {
        const container = pillsRef.current;
        if (
          event.pointerType !== 'mouse' ||
          event.button !== 0 ||
          !container ||
          container.scrollWidth <= container.clientWidth
        ) {
          return;
        }
        dragStateRef.current = {
          active: true,
          moved: false,
          pointerId: event.pointerId,
          scrollLeft: container.scrollLeft,
          startX: event.clientX,
        };
      }}
      onPointerMove={(event) => {
        const container = pillsRef.current;
        const dragState = dragStateRef.current;
        if (
          !container ||
          !dragState.active ||
          dragState.pointerId !== event.pointerId
        ) {
          return;
        }
        const distance = event.clientX - dragState.startX;
        if (!dragState.moved && Math.abs(distance) > 3) {
          dragState.moved = true;
          setIsDragging(true);
          container.setPointerCapture(event.pointerId);
        }
        if (!dragState.moved) return;
        event.preventDefault();
        container.scrollLeft = dragState.scrollLeft - distance;
      }}
      onPointerUp={(event) => finishDrag(event.pointerId)}
      onDragStart={(event) => event.preventDefault()}
      ref={pillsRef}
    >
      {options.map((option) => (
        <button
          aria-pressed={value === option.value}
          className={value === option.value ? 'is-active' : ''}
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
