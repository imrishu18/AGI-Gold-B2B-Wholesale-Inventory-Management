import React, { forwardRef } from 'react';

export const VisuallyHidden = forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>(
  ({ className = '', ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={`absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0 ${className}`}
        style={{ clip: 'rect(0, 0, 0, 0)' }}
        {...props}
      />
    );
  }
);
VisuallyHidden.displayName = 'VisuallyHidden';
