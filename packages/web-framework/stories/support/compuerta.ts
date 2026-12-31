/** Holds what passes through it once closed, and lets it go on when the play says: the order in
 *  which answers land is the play's, never a timer's. */
export function compuerta() {
  const enEspera: (() => void)[] = [];
  let cerrada = false;
  return {
    cerrar: () => void (cerrada = true),
    esperando: () => enEspera.length,
    abrir: () => {
      cerrada = false;
      for (const seguir of enEspera.splice(0)) seguir();
    },
    pasar: () =>
      cerrada ? new Promise<void>((seguir) => enEspera.push(seguir)) : Promise.resolve(),
  };
}
