import { forwardRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  error?: boolean;
  fullWidth?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className = "",
      leftIcon,
      rightIcon,
      error = false,
      fullWidth = true,
      type = "text",
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "py-2.5 border bg-background text-primary placeholder-secondary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition rounded-lg";

    const errorStyles = error
      ? "border-red-500 focus:ring-red-500"
      : "border-border";

    const widthStyles = fullWidth ? "w-full" : "";

    const paddingStyles = leftIcon
      ? "pl-10 pr-3"
      : rightIcon
        ? "pl-3 pr-10"
        : "px-3";

    if (leftIcon || rightIcon) {
      return (
        <div className={`relative ${fullWidth ? "w-full" : ""}`}>
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <span className="h-5 w-5 text-primary">{leftIcon}</span>
            </div>
          )}
          <input
            ref={ref}
            type={type}
            className={`block ${widthStyles} ${paddingStyles} ${baseStyles} ${errorStyles} ${className}`}
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <span className="h-5 w-5 text-primary">{rightIcon}</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <input
        ref={ref}
        type={type}
        className={`block ${widthStyles} ${paddingStyles} ${baseStyles} ${errorStyles} ${className}`}
        {...props}
      />
    );
  }
);

Input.displayName = "Input";
