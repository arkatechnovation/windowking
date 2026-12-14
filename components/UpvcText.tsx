import { Fragment } from "react";

const UPVC_WORD_REGEX = /\bupvc\b/i;
const UPVC_SPLIT_REGEX = /(\bupvc\b)/gi;

/** Normalizes any whole-word casing of "upvc" to "uPVC". */
export function formatUpvc(text: string): string {
  return text.replace(UPVC_SPLIT_REGEX, "uPVC");
}

/**
 * Renders text so every whole-word "uPVC" stays "uPVC" even inside
 * `uppercase` CSS containers.
 */
export default function UpvcText({ text }: { text: string }) {
  if (!UPVC_WORD_REGEX.test(text)) {
    return <>{text}</>;
  }

  return (
    <>
      {text.split(UPVC_SPLIT_REGEX).map((part, index) =>
        UPVC_WORD_REGEX.test(part) ? (
          <span key={index} className="normal-case">
            uPVC
          </span>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        )
      )}
    </>
  );
}
