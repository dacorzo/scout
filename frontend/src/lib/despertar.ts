/**
 * El plan gratis de Render apaga el backend tras 15 minutos sin visitas y la siguiente visita
 * tarda alrededor de un minuto (docs/publicar.md). Si una llamada lleva más de 5 segundos se
 * avisa «Estamos prendiendo Scout» (components/Despertando.tsx) y el aviso se quita al contestar.
 * Ninguna llamada se corta antes de 90 segundos.
 */
export const AVISO_MS = 5_000;
export const LIMITE_MS = 90_000;

let lentas = 0;
const oyentes = new Set<(hay: boolean) => void>();
const avisar = () => oyentes.forEach((o) => o(lentas > 0));

export function escucharDespertar(fn: (hay: boolean) => void) {
  oyentes.add(fn);
  fn(lentas > 0);
  return () => {
    oyentes.delete(fn);
  };
}

/** `fetch` con el aviso de arriba y un límite de 90 s (también respeta la señal de quien llama). */
export async function fetchConAviso(url: string, init: RequestInit = {}): Promise<Response> {
  const control = new AbortController();
  const externa = init.signal;
  const alAbortar = () => control.abort();
  if (externa) {
    if (externa.aborted) control.abort();
    else externa.addEventListener("abort", alAbortar);
  }
  let lenta = false;
  const aviso = setTimeout(() => {
    lenta = true;
    lentas++;
    avisar();
  }, AVISO_MS);
  const limite = setTimeout(() => control.abort(), LIMITE_MS);
  try {
    return await fetch(url, { ...init, signal: control.signal });
  } finally {
    clearTimeout(aviso);
    clearTimeout(limite);
    externa?.removeEventListener("abort", alAbortar);
    if (lenta) {
      lentas--;
      avisar();
    }
  }
}
