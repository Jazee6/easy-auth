import type { ComponentProps } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";

import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

const CODE_LENGTH = 6;

type CodeInputProps = Pick<
  ComponentProps<typeof InputOTP>,
  "id" | "name" | "value" | "onBlur" | "onChange" | "disabled" | "autoFocus" | "aria-invalid"
>;

/** The six-digit code of an email or an authenticator app. */
export function CodeInput(props: CodeInputProps) {
  return (
    <InputOTP
      maxLength={CODE_LENGTH}
      pattern={REGEXP_ONLY_DIGITS}
      autoComplete="one-time-code"
      {...props}
    >
      <InputOTPGroup>
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <InputOTPSlot key={index} index={index} />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
