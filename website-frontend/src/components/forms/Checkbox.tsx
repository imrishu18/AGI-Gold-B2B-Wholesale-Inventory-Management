import React, { forwardRef } from 'react';

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className = '', invalid, ...props }, ref) => {
    return (
      <input
        type="checkbox"
        ref={ref}
        className={`h-4 w-4 rounded border-border-default text-primary focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${
          invalid ? 'border-danger' : ''
        } ${className}`}
        aria-invalid={invalid}
        {...props}
      />
    );
  }
);
Checkbox.displayName = 'Checkbox';
