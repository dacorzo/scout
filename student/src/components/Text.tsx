import { Text as RNText, type TextProps } from "react-native";

import { colors, type, type TypeVariant } from "@/constants/theme";

/** Text in Inter with a variant from the type scale. Defaults to body on ink. */
export function Text({ variant = "body", style, ...rest }: TextProps & { variant?: TypeVariant }) {
  return <RNText style={[{ color: colors.ink }, type[variant], style]} {...rest} />;
}
