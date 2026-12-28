"use client";

import { useState } from "react";

const CHARACTER_LIMIT = 500;

interface ExpandableTextProps {
  text: string;
  className?: string;
}

export function ExpandableText({ text, className = "" }: ExpandableTextProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const shouldTruncate = text.length > CHARACTER_LIMIT;
  
  const displayText = shouldTruncate && !isExpanded 
    ? text.slice(0, CHARACTER_LIMIT) + "..." 
    : text;

  return (
    <div className={className}>
      <div className="whitespace-pre-wrap break-words overflow-wrap-anywhere text-[15px] leading-7 text-[#475569] max-w-full overflow-hidden">
        {displayText}
      </div>
      {shouldTruncate && (
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="mt-2 text-sm font-semibold text-[#1746D1] hover:underline focus:outline-none"
        >
          {isExpanded ? "Read less" : "Read more..."}
        </button>
      )}
    </div>
  );
}
