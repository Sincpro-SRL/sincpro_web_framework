/** El navegador como queda en una página servida por `http` en una dirección de la red local —el
 *  servidor de una oficina, una segunda caja—: sin `crypto.randomUUID`, que solo da por `https`.
 *  Para el `beforeEach` de una historia. */
export function enLaRedLocal(): () => void {
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    configurable: true,
    value: undefined,
  });
  return () => void Reflect.deleteProperty(globalThis.crypto, "randomUUID");
}
