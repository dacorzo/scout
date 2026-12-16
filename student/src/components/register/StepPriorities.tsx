import { useEffect } from "react";
import { View } from "react-native";

import { HiddenPaySwitch, PriorityList } from "@/components/PriorityList";
import { draftActivas, type StepProps } from "@/components/register/draft";
import { Text } from "@/components/Text";
import { PrimaryButton } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { ordenDe } from "@/lib/priorities";

/**
 * Registro · «¿Qué es lo más importante para ti?» (justo después de elegir sus preferencias). Sólo las que
 * llenó; con menos de 2, register.tsx salta este paso. Lo de arriba pesa más en su compatibilidad.
 */
export function StepPriorities({ draft, set, onNext }: StepProps) {
  const order = ordenDe(draft.priorities, draftActivas(draft));
  const hasPay = order.includes("sueldo");
  // Si volvió atrás y quitó algo, el orden guardado se ajusta a lo que hay
  useEffect(() => {
    if (order.join() !== draft.priorities.join()) set("priorities", order);
  }, [order, draft.priorities, set]);

  return (
    <>
      <Text style={{ fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite }} accessibilityRole="header">
        ¿Qué es lo más importante para ti?
      </Text>
      <Text style={{ fontFamily: fonts.light, fontSize: 15, lineHeight: 21, color: colors.textMuted, marginTop: -14 }}>
        Arrastra para ordenar. Lo de arriba pesa más en tu compatibilidad.
      </Text>
      <View>
        <PriorityList order={order} onChange={(next) => set("priorities", next)} />
        {hasPay && <HiddenPaySwitch value={draft.ignoreHiddenPay} onChange={(v) => set("ignoreHiddenPay", v)} />}
      </View>
      <PrimaryButton title="Siguiente" onPress={onNext} />
    </>
  );
}
