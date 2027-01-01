import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { XCircle, Search } from "lucide-react";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = "Search...",
  autoFocus,
}) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div className="tw-relative">
      <Search
        aria-hidden="true"
        className="tw-pointer-events-none tw-absolute tw-left-3 tw-top-1/2 tw-size-3.5 -tw-translate-y-1/2 tw-text-faint"
      />
      <Input
        ref={inputRef}
        type="text"
        placeholder={placeholder}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="!tw-pl-[34px] !tw-pr-9 !tw-text-ui-small placeholder:tw-text-ui-small placeholder:tw-text-faint md:!tw-text-ui-small"
      />
      {value && (
        <Button
          variant={"secondary"}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className="tw-absolute tw-right-3 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-transform tw-rounded-full tw-p-0 tw-transition-colors"
          aria-label="Clear search"
        >
          <XCircle className="tw-size-4 tw-text-muted/60 hover:tw-text-accent-hover" />
        </Button>
      )}
    </div>
  );
};
