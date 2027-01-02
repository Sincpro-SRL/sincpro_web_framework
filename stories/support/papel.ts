/** Lo que llega al papel si se imprime ahora. No va adentro de un `waitFor`: marca la página, y
 *  la espera se repite con cada marca. */
export async function enElPapel(): Promise<string> {
  await new Promise((listo) => setTimeout(listo, 50));
  window.dispatchEvent(new Event("beforeprint"));
  try {
    const [unico, ...otros] = document.querySelectorAll<HTMLElement>('[data-print="only"]');
    return otros.length > 0 ? "más de una" : (unico?.innerText ?? "todo");
  } finally {
    window.dispatchEvent(new Event("afterprint"));
  }
}
