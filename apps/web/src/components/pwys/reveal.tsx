"use client";

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";

type RevealProps = HTMLMotionProps<"div"> & {
  /** Seconds of delay before the reveal starts. */
  delay?: number;
  /** Render as a different motion element (defaults to div). */
  as?: "div" | "span" | "li" | "section" | "h2" | "p";
};

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Fades + lifts a block into view once, with a slight blur-to-sharp finish.
 * Under prefers-reduced-motion it renders instantly with no transform.
 */
export function Reveal({ children, delay = 0, as = "div", ...rest }: RevealProps) {
  const reduced = useReducedMotion();
  const MotionTag = motion[as] as typeof motion.div;

  if (reduced) {
    return <MotionTag {...rest}>{children}</MotionTag>;
  }

  return (
    <MotionTag
      initial={{ opacity: 0, y: 28, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </MotionTag>
  );
}
