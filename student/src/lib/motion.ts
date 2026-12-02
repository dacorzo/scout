import { Easing, withDelay, withTiming } from "react-native-reanimated";

/** cubic-bezier(.16,1,.3,1): the student app's ease-out */
export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/**
 * Tab entrance (artboard "tabIn"): fade in, rise 18pt, scale from 0.985.
 * Use as `entering={tabIn(500)}`; Reanimated skips it when Reduce Motion is on.
 */
export const tabIn = (duration: number, delay = 0) => () => {
  "worklet";
  const t = (to: number) => withDelay(delay, withTiming(to, { duration, easing: EASE_OUT }));
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 18 }, { scale: 0.985 }] },
    animations: { opacity: t(1), transform: [{ translateY: t(0) }, { scale: t(1) }] },
  };
};

const RISE_EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const POP_EASE = Easing.bezier(0.2, 1.3, 0.4, 1);

/** miRise: fade in while rising 14pt (cubic-bezier(.2,.8,.2,1)) */
export const rise = (delay: number, duration = 500) => () => {
  "worklet";
  const t = (to: number) => withDelay(delay, withTiming(to, { duration, easing: RISE_EASE }));
  return { initialValues: { opacity: 0, transform: [{ translateY: 14 }] }, animations: { opacity: t(1), transform: [{ translateY: t(0) }] } };
};

/** miPop: fade in while scaling up from 0.86 with a little overshoot */
export const pop = (delay: number, duration = 700) => () => {
  "worklet";
  const t = (to: number) => withDelay(delay, withTiming(to, { duration, easing: POP_EASE }));
  return { initialValues: { opacity: 0, transform: [{ scale: 0.86 }] }, animations: { opacity: t(1), transform: [{ scale: t(1) }] } };
};
