"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useTranslations } from "next-intl";
import { selectAllInputOnClick } from "@/lib/input-selection";
import { cn } from "@/lib/utils";
import type { TxValues } from "./_tx";
import { DateInput } from "./date-input";

export const inputVariants = cva(
  "flex w-full rounded-lg border bg-surface px-3 text-sm transition-[border-color,background-color] duration-150 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      size: {
        sm: "h-11 px-2 text-base lg:h-8 lg:text-xs",
        default: "h-11 text-base lg:h-10 lg:text-sm",
        lg: "h-12 text-base",
      },
      variant: {
        default: "border-border",
        error: "border-red-500 focus:border-red-500",
      },
    },
    defaultVariants: {
      size: "default",
      variant: "default",
    },
  }
);

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">,
    VariantProps<typeof inputVariants> {
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  /** i18n key for placeholder */
  placeholderTx?: string;
  /** ICU values for `placeholderTx` */
  placeholderTxOptions?: TxValues;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, size, variant, leftIcon, rightIcon, placeholder, placeholderTx, placeholderTxOptions, onClick, type, ...props }, ref) => {
    const t = useTranslations();
    const finalPlaceholder = placeholderTx ? t(placeholderTx, placeholderTxOptions) : placeholder;
    const handleClick = (event: React.MouseEvent<HTMLInputElement>) => {
      onClick?.(event);
      if (type === "search") selectAllInputOnClick(event);
    };

    if (type === "date" || type === "datetime-local") {
      return <DateInput {...props} type={type === "date" ? "date" : "datetime-local"} onClick={onClick} ref={ref} placeholder={finalPlaceholder} className={cn(inputVariants({ size, variant }), className)} />;
    }

    if (leftIcon || rightIcon) {
      return (
        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none [&_svg]:size-4">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            type={type}
            onClick={handleClick}
            placeholder={finalPlaceholder}
            className={cn(
              "min-h-11 min-w-11 lg:min-h-0 lg:min-w-0",
              inputVariants({ size, variant }),
              leftIcon && "pl-10",
              rightIcon && "pr-10",
              className,
              "min-h-11 min-w-11 sm:min-h-11 sm:min-w-11 md:min-h-11 md:min-w-11",
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 [&_svg]:size-4">
              {rightIcon}
            </div>
          )}
        </div>
      );
    }
    return (
      <input
        ref={ref}
        type={type}
        onClick={handleClick}
        placeholder={finalPlaceholder}
        className={cn(
          "min-h-11 min-w-11 lg:min-h-0 lg:min-w-0",
          inputVariants({ size, variant }),
          className,
          "min-h-11 min-w-11 sm:min-h-11 sm:min-w-11 md:min-h-11 md:min-w-11",
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

// Textarea
const textareaVariants = cva(
  "flex w-full rounded-lg border bg-surface px-3 py-2 text-base lg:text-sm transition-[border-color,background-color] duration-150 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "border-border",
        error: "border-red-500 focus:border-red-500",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    VariantProps<typeof textareaVariants> {
  placeholderTx?: string;
  placeholderTxOptions?: TxValues;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, variant, rows = 3, placeholder, placeholderTx, placeholderTxOptions, ...props }, ref) => {
    const t = useTranslations();
    const finalPlaceholder = placeholderTx ? t(placeholderTx, placeholderTxOptions) : placeholder;

    return (
      <textarea
        ref={ref}
        rows={rows}
        placeholder={finalPlaceholder}
        className={cn(
          "min-h-11 min-w-11 lg:min-h-0 lg:min-w-0",
          textareaVariants({ variant }),
          className,
          "min-h-11 min-w-11 sm:min-h-11 sm:min-w-11 md:min-h-11 md:min-w-11",
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";
