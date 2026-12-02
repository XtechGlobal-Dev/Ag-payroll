"use client";

import { useEffect, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  onValue: (v: number) => void;
};

/**
 * Number field that keeps what the person typed ("7.", "") while reporting the parsed value,
 * the way the artifact's inputs behave (they are never re-written mid-typing).
 */
export function NumberInput({ value, onValue, ...rest }: Props) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    if ((parseFloat(text) || 0) !== value) setText(String(value));
    // Only resync when the stored value changes from elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onChange={(ev) => {
        setText(ev.target.value);
        onValue(Math.max(0, parseFloat(ev.target.value) || 0));
      }}
    />
  );
}

type BlankableProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | "";
  onValue: (v: number | "") => void;
};

/** Number field that may be left empty: reports "" for an empty box, otherwise the parsed value (never below 0). */
export function BlankableNumberInput({ value, onValue, ...rest }: BlankableProps) {
  const [text, setText] = useState(String(value));
  const parse = (t: string): number | "" => (t === "" ? "" : Math.max(0, parseFloat(t) || 0));

  useEffect(() => {
    if (parse(text) !== value) setText(String(value));
    // Only resync when the stored value changes from elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onChange={(ev) => {
        setText(ev.target.value);
        onValue(parse(ev.target.value));
      }}
    />
  );
}
