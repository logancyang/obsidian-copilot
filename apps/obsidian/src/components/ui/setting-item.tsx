import React, { useId, useMemo } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import { SettingSwitch } from "@/components/ui/setting-switch";
import { ChevronDown } from "lucide-react";
import { SettingSlider } from "@/components/ui/setting-slider";
import { debounce } from "@/lib/debounce";

type InputType =
  | "text"
  | "password"
  | "number"
  | "textarea"
  | "switch"
  | "select"
  | "custom"
  | "slider";

interface SelectOption {
  label: string;
  value: string | number;
}

interface BaseSettingItemProps {
  type: InputType;
  title: React.ReactNode;
  description?: string | React.ReactNode;
  className?: string;
  disabled?: boolean;
}

interface TextSettingItemProps extends BaseSettingItemProps {
  type: "text" | "password" | "number";
  value?: string | number;
  onChange?: (value: string) => void;
  placeholder?: string;
}

interface TextareaSettingItemProps extends BaseSettingItemProps {
  type: "textarea";
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  rows?: number;
}

interface SwitchSettingItemProps extends BaseSettingItemProps {
  type: "switch";
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

interface SelectSettingItemProps extends BaseSettingItemProps {
  type: "select";
  value?: string | number;
  onChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  controlClassName?: string;
}

interface CustomSettingItemProps extends BaseSettingItemProps {
  type: "custom";
  children: React.ReactNode;
  fillWhenNarrow?: boolean;
}

interface SliderSettingItemProps extends BaseSettingItemProps {
  type: "slider";
  value?: number;
  onChange?: (value: number) => void;
  min: number;
  max: number;
  step: number;
  suffix?: string;
}

type SettingItemProps =
  | TextSettingItemProps
  | TextareaSettingItemProps
  | SwitchSettingItemProps
  | SelectSettingItemProps
  | CustomSettingItemProps
  | SliderSettingItemProps;

export function SettingItem(props: SettingItemProps) {
  const { title, description, className, disabled } = props;
  const titleId = useId();

  const onChange: ((value: string | number) => void) | undefined =
    "onChange" in props ? props.onChange : undefined;
  const debouncedOnChange = useMemo(() => {
    if (!onChange) return;
    return debounce((value: string | number) => {
      onChange(value);
    }, 1000);
  }, [onChange]);

  const renderControl = () => {
    switch (props.type) {
      case "text":
      case "number":
        return (
          <Input
            type={props.type}
            defaultValue={props.value}
            onChange={(e) => {
              debouncedOnChange?.(e.target.value);
            }}
            placeholder={props.placeholder}
            disabled={disabled}
            className="tw-w-full @lg/settings:tw-w-[200px]"
          />
        );

      case "password":
        return (
          <PasswordInput
            value={props.value !== undefined ? String(props.value) : undefined}
            onChange={(value) => {
              debouncedOnChange?.(value);
            }}
            placeholder={props.placeholder}
            disabled={disabled}
            className="tw-w-full @lg/settings:tw-w-[200px]"
          />
        );

      case "textarea":
        return (
          <Textarea
            defaultValue={props.value}
            onChange={(e) => {
              debouncedOnChange?.(e.target.value);
            }}
            placeholder={props.placeholder}
            rows={props.rows || 3}
            disabled={disabled}
            className="tw-min-h-[80px] tw-w-full @lg/settings:tw-w-[300px]"
          />
        );

      case "switch":
        return (
          <SettingSwitch
            checked={props.checked}
            onCheckedChange={props.onCheckedChange}
            aria-labelledby={titleId}
            disabled={disabled}
          />
        );

      case "select":
        return (
          <div
            className={cn(
              "tw-group tw-relative tw-w-full @lg/settings:tw-w-[200px]",
              props.controlClassName
            )}
          >
            <select
              value={props.value?.toString()}
              onChange={(e) => props.onChange?.(e.target.value)}
              disabled={disabled}
              className={cn(
                "tw-w-full tw-appearance-none",
                "tw-flex tw-h-9 tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-dropdown tw-px-3 tw-py-1 tw-pr-8",
                "tw-text-left tw-text-sm !tw-shadow tw-transition-colors",
                "focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-ring",
                "disabled:tw-cursor-not-allowed disabled:tw-opacity-50",
                "hover:tw-bg-interactive-hover hover:tw-text-normal"
              )}
            >
              {props.placeholder && (
                <option value="" disabled>
                  {props.placeholder}
                </option>
              )}
              {props.options.map((option) => (
                <option key={option.value} value={option.value.toString()}>
                  {option.label}
                </option>
              ))}
            </select>
            <div
              className={cn(
                "tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-2",
                "tw-transition-colors group-hover:[&>svg]:tw-text-normal",
                disabled && "tw-opacity-50"
              )}
            >
              <ChevronDown className="tw-size-4" />
            </div>
          </div>
        );

      case "slider":
        return (
          <SettingSlider
            value={props.value || 0}
            onChange={props.onChange}
            min={props.min}
            max={props.max}
            step={props.step}
            suffix={props.suffix}
            disabled={disabled}
            className="tw-w-full @lg/settings:tw-w-[208px]"
          />
        );

      case "custom":
        return props.children;
    }
  };

  const fillWhenNarrow = props.type === "custom" ? props.fillWhenNarrow : props.type !== "switch";

  return (
    <div
      className={cn(
        "tw-flex tw-min-h-[52px] tw-w-full tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-6 tw-gap-y-3 tw-py-2.5",
        className
      )}
    >
      <div
        className={cn(
          "tw-min-w-0 tw-max-w-[400px] tw-flex-1 tw-space-y-1.5",
          props.type === "switch" ? "tw-basis-0" : "tw-basis-40"
        )}
      >
        <div
          id={titleId}
          className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-text-sm tw-font-medium tw-leading-4"
        >
          {title}
        </div>
        {description && <div className="tw-text-xs tw-leading-4 tw-text-muted">{description}</div>}
      </div>
      <div className={cn("tw-max-w-full", fillWhenNarrow && "tw-w-full @lg/settings:tw-w-auto")}>
        {renderControl()}
      </div>
    </div>
  );
}
